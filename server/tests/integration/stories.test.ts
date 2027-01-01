import mongoose, { trusted, Types } from "mongoose";
import sharp from "sharp";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { realtime } from "../../src/lib/drivers/realtime.js";
import { storage } from "../../src/lib/drivers/storage.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import {
  endForeverStories,
  generateStories,
  generatorStatus,
  styleFor,
  writeBatch,
} from "../../src/modules/stories/auto-stories.service.js";
import {
  Highlight,
  StoryComment,
  StoryLike,
  StoryView,
} from "../../src/modules/stories/story-social.model.js";
import { sweepUploads } from "../../src/modules/stories/story-upload.js";
import {
  Story,
  StoryUpload,
  type StoryFields,
} from "../../src/modules/stories/story.model.js";
import {
  expireStory,
  sweepStories,
} from "../../src/modules/stories/story.service.js";
import type {
  OwnStory,
  PublicStoryComment,
  PublicStoryRing,
} from "../../src/modules/stories/story.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});
const techhub = data.stores.find((s) => s.slug === "techhub")!;
const vendora = data.stores.find((s) => s.isPlatform)!;
/** The generator's live stories of a store, written in `beforeEach`. */
const liveOf = (storeId: Types.ObjectId) =>
  Story.find({ storeId, auto: true }).sort({ createdAt: 1 }).lean();
let techhubStory: StoryFields;

const get = (path: string, jar?: Jar) => {
  const req = request(app).get(`/api/v1${path}`);
  return jar ? req.set("Cookie", cookieHeader(jar)) : req;
};
const send = (
  method: "post" | "put" | "patch" | "delete",
  path: string,
  jar: Jar | null,
  body?: object,
) => {
  const req = request(app)[method](`/api/v1${path}`).set("Origin", APP_ORIGIN);
  return (
    jar
      ? req.set("Cookie", cookieHeader(jar)).set("X-CSRF-Token", jar.csrf_token)
      : req
  ).send(body);
};
const uploadPhoto = async (jar: Jar) => {
  const png = await sharp({
    create: { width: 900, height: 1600, channels: 3, background: "#1b2230" },
  })
    .png()
    .toBuffer();
  const res = await request(app)
    .post("/api/v1/uploads/images?kind=story")
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .attach("file", png, "story.png")
    .expect(201);
  return (res.body as { data: { url: string } }).data.url;
};

let seller: Jar;
let buyer: Jar;
let admin: Jar;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  // The live row is the generator's (the seed has only highlights' stories).
  await writeBatch(Date.now(), 102);
  techhubStory = (await liveOf(techhub._id))[0]!;
  const s = await createUser({ email: "seller@example.com" });
  await User.updateOne({ _id: s._id }, { storeId: techhub._id });
  seller = await signIn(app, "seller@example.com");
  await createUser({ email: "buyer@example.com" });
  buyer = await signIn(app, "buyer@example.com");
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
});

describe("the row", () => {
  it("lists every active store with live stories, with their products", async () => {
    const res = await get("/stories").expect(200);
    // Never cached: a new batch shows at once.
    expect(res.headers["cache-control"]).toBe("no-store");
    const rings = (res.body as { data: PublicStoryRing[] }).data;
    expect(rings.length).toBe(data.stores.length);
    for (const ring of rings) {
      expect(ring.stories.length).toBeGreaterThan(0);
      for (const s of ring.stories) {
        expect(s.style).not.toBeNull();
        expect(s.products.length).toBe(1);
        // Posted over the last 3 hours.
        expect(Date.now() - Date.parse(s.createdAt)).toBeLessThan(10_800_000);
      }
    }
    // The highlights' older stories have left the row.
    const ids = rings.flatMap((r) => r.stories.map((s) => s.id));
    for (const s of data.stories) expect(ids).not.toContain(String(s._id));

    await Store.updateOne({ _id: techhub._id }, { status: "suspended" });
    const after = (await get("/stories").expect(200)).body as {
      data: PublicStoryRing[];
    };
    expect(after.data.map((r) => r.store.slug)).not.toContain("techhub");
    await get("/stores/techhub/stories").expect(404);
  });

  it("leaves out products the store no longer has in stock", async () => {
    await Offer.updateMany(
      { storeId: techhub._id, productId: techhubStory.productIds[0] },
      { stock: 0 },
    );
    const ring = (await get("/stores/techhub/stories").expect(200)).body as {
      data: PublicStoryRing;
    };
    const story = ring.data.stories.find(
      (s) => s.id === String(techhubStory._id),
    );
    expect(story?.products).toEqual([]);
  });
});

describe("views, clicks and likes", () => {
  it("counts a person's view once, and not the store's own", async () => {
    const id = String(techhubStory._id);
    await send("post", `/stories/${id}/view`, null).expect(401);
    await send("post", `/stories/${id}/view`, buyer).expect(204);
    await send("post", `/stories/${id}/view`, buyer).expect(204);
    await send("post", `/stories/${id}/view`, seller).expect(204);
    const story = await Story.findById(id).lean();
    expect(story!.viewCount).toBe(techhubStory.viewCount + 1);
    const mine = (await get("/me/stories", buyer).expect(200)).body as {
      data: { seen: string[] };
    };
    expect(mine.data.seen).toContain(id);
    // The seller's own view isn't counted, but stays seen after a reload.
    const own = (await get("/me/stories", seller).expect(200)).body as {
      data: { seen: string[] };
    };
    expect(own.data.seen).toContain(id);
  });

  it("leaves a story the generator drew a view for unseen", async () => {
    const id = String(techhubStory._id);
    const me = await User.findOne({ email: "buyer@example.com" }).lean();
    await StoryView.create({
      storyId: techhubStory._id,
      userId: me!._id,
      at: new Date(),
      drawn: true,
    });
    const seen = async () =>
      (
        (await get("/me/stories", buyer).expect(200)).body as {
          data: { seen: string[] };
        }
      ).data.seen;
    expect(await seen()).not.toContain(id);
    // Watching it for real marks it seen, counted once already.
    await send("post", `/stories/${id}/view`, buyer).expect(204);
    expect(await seen()).toContain(id);
    expect((await Story.findById(id).lean())!.viewCount).toBe(
      techhubStory.viewCount,
    );
  });

  it("counts a guest's view once per browser", async () => {
    const id = String(techhubStory._id);
    const view = (device?: string) => {
      const req = send("post", `/stories/${id}/guest-view`, null);
      return device ? req.set("X-Device-Id", device) : req;
    };
    await view().expect(422);
    await view("a".repeat(20)).expect(204);
    await view("a".repeat(20)).expect(204);
    await view("b".repeat(20)).expect(204);
    expect((await Story.findById(id).lean())!.viewCount).toBe(
      techhubStory.viewCount + 2,
    );
  });

  it("tells open pages live what changed (owner, 2027-01-01)", async () => {
    const publish = vi.spyOn(realtime(), "publish");
    const id = String(techhubStory._id);
    await send("put", `/stories/${id}/like`, buyer).expect(200);
    await send("post", `/stories/${id}/comments`, buyer, { body: "Hi" }).expect(
      201,
    );
    await settleAfterResponse();
    expect(publish).toHaveBeenLastCalledWith(
      "public-stories",
      "story.updated",
      expect.objectContaining({
        id,
        likeCount: techhubStory.likeCount + 1,
        commentCount: techhubStory.commentCount + 1,
      }),
    );
    publish.mockClear();
    await send("patch", `/seller/stories/${id}`, seller, {
      caption: "New",
    }).expect(200);
    await settleAfterResponse();
    expect(publish).toHaveBeenCalledWith("public-stories", "stories.updated", {
      storeId: String(techhub._id),
    });
    publish.mockRestore();
  });

  it("counts Shop presses from anyone", async () => {
    const id = String(techhubStory._id);
    await send("post", `/stories/${id}/click`, null).expect(204);
    await send(
      "post",
      `/stories/${new Types.ObjectId().toHexString()}/click`,
      null,
    ).expect(404);
    expect((await Story.findById(id).lean())!.clickCount).toBe(
      techhubStory.clickCount + 1,
    );
  });

  it("likes and unlikes, idempotently", async () => {
    const id = String(techhubStory._id);
    await send("put", `/stories/${id}/like`, null).expect(401);
    await send("put", `/stories/${id}/like`, buyer).expect(200);
    await send("put", `/stories/${id}/like`, buyer).expect(200);
    expect((await Story.findById(id).lean())!.likeCount).toBe(
      techhubStory.likeCount + 1,
    );
    await send("delete", `/stories/${id}/like`, buyer).expect(200);
    await send("delete", `/stories/${id}/like`, buyer).expect(200);
    expect((await Story.findById(id).lean())!.likeCount).toBe(
      techhubStory.likeCount,
    );
  });
});

describe("comments", () => {
  it("posts and lists for everyone; its author or an admin deletes and restores", async () => {
    const id = String(techhubStory._id);
    await send("post", `/stories/${id}/comments`, null, { body: "Hi" }).expect(
      401,
    );
    await send("post", `/stories/${id}/comments`, buyer, { body: "  " }).expect(
      422,
    );
    const made = (
      await send("post", `/stories/${id}/comments`, buyer, {
        body: "Do you have it in blue?",
      }).expect(201)
    ).body as { data: PublicStoryComment };
    expect(made.data.author.seller).toBe(false);
    const reply = (
      await send("post", `/stories/${id}/comments`, seller, {
        body: "Soon!",
      }).expect(201)
    ).body as { data: PublicStoryComment };
    expect(reply.data.author).toMatchObject({
      seller: true,
      name: techhub.name,
    });

    const list = (await get(`/stories/${id}/comments`).expect(200)).body as {
      data: PublicStoryComment[];
    };
    expect(list.data.map((c) => c.id)).toContain(made.data.id);

    // Its author deletes it, not someone else, not even the store's seller.
    await createUser({ email: "other@example.com" });
    const stranger = await signIn(app, "other@example.com");
    for (const jar of [stranger, seller]) {
      await send("delete", `/stories/comments/${made.data.id}`, jar).expect(
        403,
      );
    }
    await send("delete", `/stories/comments/${made.data.id}`, buyer).expect(
      204,
    );
    let story = await Story.findById(id).lean();
    expect(story!.commentCount).toBe(techhubStory.commentCount + 1);
    await send(
      "post",
      `/stories/comments/${made.data.id}/restore`,
      stranger,
    ).expect(403);
    await send(
      "post",
      `/stories/comments/${made.data.id}/restore`,
      buyer,
    ).expect(204);
    story = await Story.findById(id).lean();
    expect(story!.commentCount).toBe(techhubStory.commentCount + 2);
    await send("delete", `/stories/comments/${reply.data.id}`, admin).expect(
      204,
    );

    // Undo only within 10 minutes.
    await StoryComment.updateOne(
      { _id: reply.data.id },
      { deletedAt: new Date(Date.now() - 11 * 60_000) },
    );
    await send(
      "post",
      `/stories/comments/${reply.data.id}/restore`,
      admin,
    ).expect(409);
  });
});

describe("replies", () => {
  it("threads replies under their comment, and they leave with it", async () => {
    const id = String(techhubStory._id);
    const count = async () => (await Story.findById(id).lean())!.commentCount;
    const before = await count();
    const top = (
      await send("post", `/stories/${id}/comments`, buyer, {
        body: "Does it ship to Erbil?",
      }).expect(201)
    ).body as { data: PublicStoryComment };
    const answer = (
      await send("post", `/stories/${id}/comments`, seller, {
        body: "Yes, in two days.",
        parentId: top.data.id,
      }).expect(201)
    ).body as { data: PublicStoryComment };
    expect(answer.data.parentId).toBe(top.data.id);
    // A reply to a reply joins the same thread.
    const again = (
      await send("post", `/stories/${id}/comments`, buyer, {
        body: "Thanks!",
        parentId: answer.data.id,
      }).expect(201)
    ).body as { data: PublicStoryComment };
    expect(again.data.parentId).toBe(top.data.id);
    await send("post", `/stories/${id}/comments`, buyer, {
      body: "Lost",
      parentId: new Types.ObjectId().toHexString(),
    }).expect(404);

    const list = (await get(`/stories/${id}/comments`).expect(200)).body as {
      data: PublicStoryComment[];
    };
    expect(list.data.map((c) => c.id)).not.toContain(answer.data.id);
    // Newest first: the one just posted is on top.
    expect(list.data[0]!.id).toBe(top.data.id);
    const thread = list.data.find((c) => c.id === top.data.id)!;
    expect(thread.replies.map((r) => r.id)).toEqual([
      answer.data.id,
      again.data.id,
    ]);
    expect(await count()).toBe(before + 3);

    await send("delete", `/stories/comments/${top.data.id}`, admin).expect(204);
    expect(await count()).toBe(before);
    await send(
      "post",
      `/stories/comments/${top.data.id}/restore`,
      admin,
    ).expect(204);
    expect(await count()).toBe(before + 3);
  });
});

describe("editing and liking comments", () => {
  it("lets only the author edit", async () => {
    const id = String(techhubStory._id);
    const made = (
      await send("post", `/stories/${id}/comments`, buyer, {
        body: "Nice",
      }).expect(201)
    ).body as { data: PublicStoryComment };
    expect(made.data.edited).toBe(false);
    const edited = (
      await send("patch", `/stories/comments/${made.data.id}`, buyer, {
        body: "Very nice",
      }).expect(200)
    ).body as { data: PublicStoryComment };
    expect(edited.data).toMatchObject({ body: "Very nice", edited: true });
    // Not even the store's seller.
    await send("patch", `/stories/comments/${made.data.id}`, seller, {
      body: "Changed",
    }).expect(403);
    await send("patch", `/stories/comments/${made.data.id}`, null, {
      body: "Changed",
    }).expect(401);
    await send("patch", `/stories/comments/${made.data.id}`, buyer, {
      body: " ",
    }).expect(422);
  });

  it("counts one like per person or device, guests too", async () => {
    const id = String(techhubStory._id);
    const made = (
      await send("post", `/stories/${id}/comments`, buyer, {
        body: "Like me",
      }).expect(201)
    ).body as { data: PublicStoryComment };
    const like = (jar: Jar | null, liked: boolean, device?: string) => {
      const req = send("post", `/stories/comments/${made.data.id}/like`, jar, {
        liked,
      });
      return device ? req.set("X-Device-Id", device) : req;
    };
    const count = async (req: ReturnType<typeof like>) =>
      ((await req.expect(200)).body as { data: { likeCount: number } }).data
        .likeCount;
    const device = "guest-device-0001";
    expect(await count(like(null, true, device))).toBe(1);
    // The same device again changes nothing.
    expect(await count(like(null, true, device))).toBe(1);
    expect(await count(like(buyer, true))).toBe(2);
    expect(await count(like(buyer, true, device))).toBe(2);
    expect(await count(like(null, false, device))).toBe(1);
    // A guest needs a device id.
    await like(null, true).expect(422);
    await send(
      "post",
      `/stories/comments/${new Types.ObjectId().toHexString()}/like`,
      null,
      {
        liked: true,
      },
    )
      .set("X-Device-Id", device)
      .expect(404);
    const list = (await get(`/stories/${id}/comments`).expect(200)).body as {
      data: PublicStoryComment[];
    };
    expect(list.data.find((c) => c.id === made.data.id)?.likeCount).toBe(1);
  });
});

describe("posting and deleting", () => {
  it("needs a store, or an admin for Vendora", async () => {
    await get("/seller/stories", buyer).expect(403);
    const own = (await get("/seller/stories", admin).expect(200)).body as {
      data: PublicStoryRing<OwnStory>;
    };
    expect(own.data.store.slug).toBe(vendora.slug);
    expect(own.data.stories[0]).toHaveProperty("viewCount");
  });

  it("posts the store's own uploads with its products, all or none", async () => {
    const url = await uploadPhoto(seller);
    const theirs = await uploadPhoto(admin);
    const product = String(techhubStory.productIds[0]);
    const notSold = data.offers.find(
      (o) =>
        !data.offers.some(
          (x) =>
            x.storeId.equals(techhub._id) && x.productId.equals(o.productId),
        ),
    )!.productId;

    const post = (stories: object[]) =>
      send("post", "/seller/stories", seller, { stories });
    await post([{ media: theirs, kind: "image" }]).expect(422);
    await post([{ media: "https://example.com/x.webp", kind: "image" }]).expect(
      422,
    );
    await post([{ media: url, kind: "video", durationMs: 4000 }]).expect(422);
    await post([
      { media: url, kind: "image", productIds: [String(notSold)] },
    ]).expect(422);
    expect(await Story.countDocuments({ media: url })).toBe(0);

    const res = await post([
      {
        media: url,
        kind: "image",
        caption: " Back in stock ",
        productIds: [product],
      },
    ]).expect(201);
    const [story] = (res.body as { data: OwnStory[] }).data;
    expect(story).toMatchObject({ caption: "Back in stock", likeCount: 0 });
    expect(story!.products.map((p) => p.id)).toEqual([product]);
    // A file is shared once.
    await post([{ media: url, kind: "image" }]).expect(409);

    // Deleting takes everything with it, the file too.
    await send("post", `/stories/${story!.id}/view`, buyer).expect(204);
    await send("put", `/stories/${story!.id}/like`, buyer).expect(200);
    await send("delete", `/seller/stories/${story!.id}`, admin).expect(404);
    await send("delete", `/seller/stories/${story!.id}`, seller).expect(204);
    await settleAfterResponse();
    expect(await Story.exists({ _id: story!.id })).toBeNull();
    expect(await StoryView.countDocuments({ storyId: story!.id })).toBe(0);
    expect(await StoryLike.countDocuments({ storyId: story!.id })).toBe(0);
    const key = url.split("/").at(-1)!;
    expect(await StoryUpload.exists({ key })).toBeNull();
    expect((await storage().keys()).has(key)).toBe(false);
  });

  it("posts a video with its 480p copy, and deletes both files", async () => {
    const [hd, sd] = [
      `${crypto.randomUUID()}.mp4`,
      `${crypto.randomUUID()}.mp4`,
    ];
    for (const key of [hd, sd]) {
      await StoryUpload.create({ key, storeId: techhub._id });
      await storage().put(key, Buffer.from("x"), "video/mp4");
    }
    const url = (key: string) => `/api/v1/uploads/${key}`;
    const photo = await uploadPhoto(seller);
    const post = (story: object) =>
      send("post", "/seller/stories", seller, { stories: [story] });
    const video = { kind: "video", durationMs: 4000 };
    await post({ media: photo, mediaLow: url(sd), kind: "image" }).expect(422);
    await post({ ...video, media: url(hd), mediaLow: photo }).expect(422);

    const res = await post({
      ...video,
      media: url(hd),
      mediaLow: url(sd),
    }).expect(201);
    const [story] = (res.body as { data: OwnStory[] }).data;
    expect(story).toMatchObject({ media: url(hd), mediaLow: url(sd) });
    // Either copy counts as shared.
    await post({ ...video, media: url(sd) }).expect(409);

    await send("delete", `/seller/stories/${story!.id}`, seller).expect(204);
    await settleAfterResponse();
    const keys = await storage().keys();
    expect(keys.has(hd) || keys.has(sd)).toBe(false);
    expect(
      await StoryUpload.countDocuments({ key: trusted({ $in: [hd, sd] }) }),
    ).toBe(0);
  });

  it("lists who watched and who liked, for the store only", async () => {
    const id = String(techhubStory._id);
    await send("post", `/stories/${id}/view`, buyer).expect(204);
    await send("put", `/stories/${id}/like`, buyer).expect(200);
    await get(`/seller/stories/${id}/viewers`, admin).expect(404);
    const res = (await get(`/seller/stories/${id}/viewers`, seller).expect(200))
      .body as { data: { name: string; liked: boolean }[] };
    expect(res.data[0]).toMatchObject({ name: "Test Person", liked: true });
  });

  it("never counts or lists an admin on Vendora's own stories", async () => {
    const own = (await liveOf(vendora._id))[0]!;
    const id = String(own._id);
    const before = (await Story.findById(id).lean())!.viewCount;
    await send("post", `/stories/${id}/view`, admin).expect(204);
    expect((await Story.findById(id).lean())!.viewCount).toBe(before);
    // Kept as seen, so the ring stays grey, but never listed.
    const boss = await User.findOne({ email: "boss@example.com" }).lean();
    expect(
      await StoryView.exists({ storyId: own._id, userId: boss!._id }),
    ).not.toBeNull();
    const res = (await get(`/seller/stories/${id}/viewers`, admin).expect(200))
      .body as { data: { name: string }[] };
    expect(res.data.map((v) => v.name)).not.toContain(boss!.name);
  });
});

describe("chunked uploads", () => {
  const piece = (jar: Jar, id: string, offset: number, data: Buffer) =>
    request(app)
      .put(`/api/v1/uploads/chunked/${id}?offset=${offset}`)
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader(jar))
      .set("X-CSRF-Token", jar.csrf_token)
      .set("Content-Type", "application/octet-stream")
      .send(data);
  const start = async (contentType: string, size: number) =>
    (
      (
        await send("post", "/uploads/chunked", seller, {
          contentType,
          size,
        }).expect(201)
      ).body as { data: { id: string } }
    ).data.id;
  /** Sends `file` in `size`-byte pieces; returns each answer's count. */
  const sendAll = async (id: string, file: Buffer, size: number) => {
    const counts: number[] = [];
    for (let at = 0; at < file.length; at += size) {
      const res = await piece(
        seller,
        id,
        at,
        file.subarray(at, at + size),
      ).expect(200);
      counts.push((res.body as { data: { received: number } }).data.received);
    }
    return counts;
  };

  it("takes a photo piece by piece, says where to carry on, and stores it once", async () => {
    const png = await sharp({
      create: { width: 900, height: 1600, channels: 3, background: "#1b2230" },
    })
      .png()
      .toBuffer();
    await send("post", "/uploads/chunked", buyer, {
      contentType: "image/png",
      size: png.length,
    }).expect(403);
    const id = await start("image/png", png.length);
    const size = Math.ceil(png.length / 3);

    const first = await piece(seller, id, 0, png.subarray(0, size)).expect(200);
    expect(first.body).toEqual({ data: { received: size } });
    // Not all here yet.
    await send("post", `/uploads/chunked/${id}/complete`, seller).expect(409);
    // The same piece again (its answer was lost) and one ahead change
    // nothing: the answer says where the next one starts.
    for (const at of [0, size * 2]) {
      const again = await piece(
        seller,
        id,
        at,
        png.subarray(at, at + size),
      ).expect(200);
      expect(again.body).toEqual({ data: { received: size } });
    }
    // Past the end of the file.
    await piece(seller, id, png.length - 1, Buffer.alloc(2)).expect(422);
    // Another store's upload isn't there for this one.
    await piece(buyer, id, size, png.subarray(size)).expect(403);

    await piece(seller, id, size, png.subarray(size)).expect(200);
    const done = (
      await send("post", `/uploads/chunked/${id}/complete`, seller).expect(201)
    ).body as { data: { url: string } };
    expect(done.data.url).toMatch(/\/uploads\/[0-9a-f-]{36}\.webp$/);
    const key = done.data.url.split("/").at(-1)!;
    expect(await StoryUpload.exists({ key })).toBeTruthy();
    expect((await storage().keys()).has(key)).toBe(true);
    // Asking again answers the same file.
    const again = (
      await send("post", `/uploads/chunked/${id}/complete`, seller).expect(201)
    ).body as { data: { url: string } };
    expect(again.data.url).toBe(done.data.url);
    // And it is a story upload like any other.
    await send("post", "/seller/stories", seller, {
      stories: [{ media: done.data.url, kind: "image" }],
    }).expect(201);
  });

  it("takes a video and turns away a file that isn't one", async () => {
    const video = Buffer.concat([
      Buffer.from([0, 0, 0, 24]),
      Buffer.from("ftypmp42", "latin1"),
      Buffer.alloc(5000, 7),
    ]);
    const id = await start("video/mp4", video.length);
    expect((await sendAll(id, video, 1024)).at(-1)).toBe(video.length);
    const done = (
      await send("post", `/uploads/chunked/${id}/complete`, seller).expect(201)
    ).body as { data: { url: string } };
    expect(done.data.url).toMatch(/\.mp4$/);

    const fake = Buffer.alloc(3000, 1);
    const bad = await start("video/mp4", fake.length);
    await sendAll(bad, fake, 1024);
    await send("post", `/uploads/chunked/${bad}/complete`, seller).expect(415);
    // Photos stay at 5 MB, videos at 50 MB.
    await send("post", "/uploads/chunked", seller, {
      contentType: "image/jpeg",
      size: 6 * 1024 * 1024,
    }).expect(422);
  });
});

describe("editing a story", () => {
  it("edits a live story's caption and products, for its store only", async () => {
    const url = await uploadPhoto(seller);
    const product = String(techhubStory.productIds[0]);
    const notSold = data.offers.find(
      (o) =>
        !data.offers.some(
          (x) =>
            x.storeId.equals(techhub._id) && x.productId.equals(o.productId),
        ),
    )!.productId;
    const made = (
      await send("post", "/seller/stories", seller, {
        stories: [{ media: url, kind: "image", caption: "Old" }],
      }).expect(201)
    ).body as { data: OwnStory[] };
    const id = made.data[0]!.id;
    const edit = (jar: Jar | null, body: object) =>
      send("patch", `/seller/stories/${id}`, jar, body);

    await edit(null, { caption: "x" }).expect(401);
    await edit(buyer, { caption: "x" }).expect(403);
    await edit(admin, { caption: "x" }).expect(404);
    await edit(seller, { productIds: [String(notSold)] }).expect(422);
    await edit(seller, { media: url }).expect(422);

    const res = (
      await edit(seller, { caption: " New ", productIds: [product] }).expect(
        200,
      )
    ).body as { data: OwnStory };
    expect(res.data.caption).toBe("New");
    expect(res.data.products.map((p) => p.id)).toEqual([product]);
    // An empty caption takes it off.
    await edit(seller, { caption: "" }).expect(200);
    expect((await Story.findById(id).lean())!.caption).toBeUndefined();

    // Past its 24 hours (a highlight may keep it), it stays as it is.
    await Story.updateOne({ _id: id }, { expiresAt: new Date(Date.now() - 1) });
    await edit(seller, { caption: "Late" }).expect(409);
  });

  it("edits the store's live drawn stories too", async () => {
    const drawn = techhubStory;
    expect(drawn.style).toBeTruthy();
    const res = (
      await send("patch", `/seller/stories/${String(drawn._id)}`, seller, {
        caption: "Now",
      }).expect(200)
    ).body as { data: OwnStory };
    expect(res.data.caption).toBe("Now");
  });
});

describe("expiry and highlights", () => {
  it("expires a story past its time unless a highlight keeps it", async () => {
    // TechHub's first highlight: the seller below deletes it.
    const highlight = data.highlights.find((h) =>
      h.storeId.equals(techhub._id),
    )!;
    const kept = highlight.storyIds[0]!;
    await expireStory(String(kept));
    expect(await Story.exists({ _id: kept })).not.toBeNull();

    const loose = new Types.ObjectId();
    await Story.create({
      _id: loose,
      storeId: techhub._id,
      kind: "image",
      media: "/api/v1/uploads/x.webp",
      createdAt: new Date(Date.now() - 2 * 86_400_000),
      expiresAt: new Date(Date.now() - 86_400_000),
    });
    expect(await sweepStories()).toBe(1);
    expect(await Story.exists({ _id: loose })).toBeNull();

    // Deleting the highlight lets its expired story go.
    await send(
      "delete",
      `/seller/highlights/${String(highlight._id)}`,
      seller,
    ).expect(204);
    await settleAfterResponse();
    expect(await Story.exists({ _id: kept })).toBeNull();
    // The other highlight's stay.
    const other = data.highlights.find(
      (h) => h.storeId.equals(techhub._id) && !h._id.equals(highlight._id),
    )!;
    expect(await Story.exists({ _id: other.storyIds[0] })).not.toBeNull();
  });

  it("makes, renames, reorders and shows highlights on the store page", async () => {
    const live = await liveOf(techhub._id);
    expect(live.length).toBeGreaterThan(1);
    const made = (
      await send("post", "/seller/highlights", seller, {
        title: "Phones",
        storyIds: [String(live[0]!._id)],
      }).expect(201)
    ).body as { data: { id: string } };
    await send("post", "/seller/highlights", seller, {
      title: "Theirs",
      storyIds: [
        String(data.stories.find((s) => !s.storeId.equals(techhub._id))!._id),
      ],
    }).expect(422);
    await send("patch", `/seller/highlights/${made.data.id}`, seller, {
      title: "Top phones",
      storyIds: live.map((s) => String(s._id)).reverse(),
    }).expect(200);
    await send("patch", `/seller/highlights/${made.data.id}`, admin, {
      title: "Nope",
    }).expect(404);
    // The cover is one of its own stories.
    await send("patch", `/seller/highlights/${made.data.id}`, seller, {
      coverId: String(live[1]!._id),
    }).expect(200);
    await send("patch", `/seller/highlights/${made.data.id}`, seller, {
      coverId: new Types.ObjectId().toHexString(),
    }).expect(422);
    // The seller's own list carries the cover for the Add to highlight sheet.
    const own = (await get("/seller/highlights", seller).expect(200)).body as {
      data: { id: string; coverId: string | null; cover: { id: string } }[];
    };
    expect(own.data.find((h) => h.id === made.data.id)).toMatchObject({
      coverId: String(live[1]!._id),
      cover: { id: String(live[1]!._id) },
    });
    // Or an image it uploaded; a link from elsewhere is refused.
    const image = "/api/v1/uploads/0f8fad5b-d9cb-469f-a165-70867728950e.webp";
    await send("patch", `/seller/highlights/${made.data.id}`, seller, {
      coverImage: "https://example.com/x.webp",
    }).expect(422);
    await send("patch", `/seller/highlights/${made.data.id}`, seller, {
      coverImage: image,
    }).expect(200);
    const page = (await get("/stores/techhub/highlights").expect(200)).body as {
      data: {
        title: string;
        stories: { id: string }[];
        coverId: string | null;
        coverImage: string | null;
      }[];
    };
    const mine = page.data.find((h) => h.title === "Top phones")!;
    expect(mine.stories.map((s) => s.id)).toEqual(
      live.map((s) => String(s._id)).reverse(),
    );
    expect(mine).toMatchObject({
      coverId: String(live[1]!._id),
      coverImage: image,
    });
    const seeded = data.highlights.filter((h) =>
      h.storeId.equals(techhub._id),
    ).length;
    expect(page.data.length).toBe(seeded + 1);
    expect(await Highlight.countDocuments({ storeId: techhub._id })).toBe(
      seeded + 1,
    );
    // Picking a story as the cover takes the image off.
    await send("patch", `/seller/highlights/${made.data.id}`, seller, {
      coverId: String(live[0]!._id),
    }).expect(200);
    const again = (await get("/stores/techhub/highlights").expect(200))
      .body as { data: { title: string; coverImage: string | null }[] };
    expect(again.data.find((h) => h.title === "Top phones")!.coverImage).toBe(
      null,
    );
  });
});

describe("story files", () => {
  it("removes an upload nobody shared after 24 hours, and keeps a shared one", async () => {
    const day = 24 * 60 * 60 * 1000;
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: "#fff" },
    })
      .webp()
      .toBuffer();
    const keep = await storage().put(
      `${crypto.randomUUID()}.webp`,
      png,
      "image/webp",
    );
    const lose = await storage().put(
      `${crypto.randomUUID()}.webp`,
      png,
      "image/webp",
    );
    const old = new Date(Date.now() - day - 120_000);
    await StoryUpload.create([
      { key: keep.key, storeId: techhub._id, createdAt: old },
      { key: lose.key, storeId: techhub._id, createdAt: old },
    ]);
    await Story.updateOne({ _id: techhubStory._id }, { media: keep.url });

    expect(await sweepUploads()).toBe(2);
    expect(await StoryUpload.exists({ key: lose.key })).toBeNull();
    expect((await storage().keys()).has(lose.key)).toBe(false);
    expect(await StoryUpload.exists({ key: keep.key })).toBeTruthy();
    expect((await storage().keys()).has(keep.key)).toBe(true);
  });
});

describe("the story generator", () => {
  it("posts a new batch every 36 hours, each story ending after 24", async () => {
    const now = Date.now();
    const first = await Story.find({ auto: true }).sort({ _id: 1 }).lean();
    // The same batch on the same data is the same stories, ids too: pages
    // cached before a demo reset still open them.
    await Story.deleteMany({ auto: true });
    await writeBatch(now, 102);
    const again = await Story.find({ auto: true }).sort({ _id: 1 }).lean();
    expect(again.map((s) => String(s._id))).toEqual(
      first.map((s) => String(s._id)),
    );
    expect(again.map((s) => String(s.productIds[0]))).toEqual(
      first.map((s) => String(s.productIds[0])),
    );
    // A fresh database has no batch yet: one at once (as on a reset).
    const made = await generateStories(now);
    expect(made).toBeGreaterThan(0);
    // The batch before stays: its stories end by themselves.
    const batch = await Story.find({
      auto: true,
      _id: trusted({ $nin: first.map((s) => s._id) }),
    }).lean();
    expect(batch.length).toBe(made);
    expect(await Story.countDocuments({ auto: true })).toBe(
      made + first.length,
    );
    const perStore = new Map<string, number>();
    for (const s of batch) {
      perStore.set(
        String(s.storeId),
        (perStore.get(String(s.storeId)) ?? 0) + 1,
      );
      expect(s.expiresAt!.getTime()).toBe(s.createdAt.getTime() + 86_400_000);
      expect(now - s.createdAt.getTime()).toBeLessThan(10_800_000);
      expect(s.productIds.length).toBe(1);
      expect(s.style).toBeTruthy();
    }
    expect(perStore.size).toBe(data.stores.length);
    for (const n of perStore.values()) expect(n).toBeLessThanOrEqual(3);
    expect(batch.some((s) => s.caption)).toBe(true);

    // Views, likes and comments from the demo buyers (the store answering
    // some), never from a real account, counted on each story; only a buyer
    // who watched likes or comments, after the view.
    const buyerIds = new Set(
      data.users
        .filter((u) => u.role === "user" && !u.storeId)
        .map((u) => String(u._id)),
    );
    const owners = new Set(data.stores.map((s) => String(s.ownerId)));
    const ids = trusted({ $in: batch.map((s) => s._id) });
    const views = await StoryView.find({ storyId: ids }).lean();
    const likes = await StoryLike.find({ storyId: ids }).lean();
    const said = await StoryComment.find({ storyId: ids }).lean();
    expect(likes.length).toBeGreaterThan(0);
    expect(said.length).toBeGreaterThan(0);
    const viewAt = (storyId: Types.ObjectId, userId: Types.ObjectId) =>
      views.find((v) => v.storyId.equals(storyId) && v.userId.equals(userId))
        ?.at;
    for (const v of views) expect(buyerIds.has(String(v.userId))).toBe(true);
    for (const l of likes) {
      expect(viewAt(l.storyId, l.userId)!.getTime()).toBeLessThanOrEqual(
        l.createdAt.getTime(),
      );
    }
    for (const c of said) {
      if (c.parentId) {
        expect(owners.has(String(c.userId))).toBe(true);
        continue;
      }
      expect(viewAt(c.storyId, c.userId)!.getTime()).toBeLessThanOrEqual(
        c.createdAt.getTime(),
      );
    }
    for (const s of batch) {
      expect(s.viewCount).toBe(
        views.filter((v) => v.storyId.equals(s._id)).length,
      );
      expect(s.likeCount).toBe(
        likes.filter((l) => l.storyId.equals(s._id)).length,
      );
      expect(s.commentCount).toBe(
        said.filter((c) => c.storyId.equals(s._id)).length,
      );
    }

    // The admin sees the batch and the tick that writes the next one.
    const status = await generatorStatus(now);
    expect(status.lastAt).toBe(new Date(now).toISOString());
    expect(status.live).toBe(batch.length + first.length);
    expect(status.everyHours).toBe(36);
    // Due a whole gap after it, to the second (a one-off tick then).
    expect(Date.parse(status.nextAt)).toBe(now + 36 * 3_600_000);
    await get("/admin/stories/generator", buyer).expect(403);
    await get("/admin/stories/generator", admin).expect(200);

    // Not due 12, 24 or 35.5 hours on; due at 36 (a few minutes early counts).
    expect(await generateStories(now + 12 * 3_600_000)).toBe(0);
    expect(await generateStories(now + 24 * 3_600_000)).toBe(0);
    expect(await generateStories(now + 35.5 * 3_600_000)).toBe(0);
    expect(await generateStories(now + 36 * 3_600_000)).toBeGreaterThan(0);
    // An admin may space them out: 48 hours on, not due 12 hours later.
    await send("patch", "/admin/settings", admin, {
      storyEveryHours: 48,
    }).expect(200);
    await send("patch", "/admin/settings", admin, {
      storyEveryHours: 30,
    }).expect(422);
    expect(await generateStories(now + 47.5 * 3_600_000)).toBe(0);
    expect(await generateStories(now + 83 * 3_600_000)).toBe(0);
    expect(await generateStories(now + 84 * 3_600_000)).toBeGreaterThan(0);

    const made2 = await Story.find({
      auto: true,
      expiresAt: trusted({ $gt: new Date(now + 84 * 3_600_000) }),
    }).lean();
    // Expiring a generated story keeps its product photo.
    await Story.updateOne(
      { _id: made2[0]!._id },
      { expiresAt: new Date(Date.now() - 1000) },
    );
    await expireStory(String(made2[0]!._id));
    expect(await Story.exists({ _id: made2[0]!._id })).toBeNull();
  });

  it("turns a never-ending demo story into an ordinary one", async () => {
    const now = Date.now();
    const { _id } = await Story.create({
      storeId: techhub._id,
      kind: "image",
      media: techhubStory.media,
      productIds: techhubStory.productIds,
      style: "spotlight",
      isDemo: true,
      createdAt: new Date(now - 3 * 86_400_000 - 5 * 3_600_000),
      expiresAt: null,
    });
    await endForeverStories(now);
    const s = (await Story.findById(_id).lean())!;
    expect(s.createdAt.getTime()).toBe(now - 5 * 3_600_000);
    expect(s.expiresAt!.getTime()).toBe(now + 19 * 3_600_000);
    expect(s.isDemo).toBeUndefined();
  });

  it("seeds talk only from who watched", () => {
    const watched = (storyId: Types.ObjectId, userId: Types.ObjectId) =>
      data.storyViews.some(
        (v) => v.storyId.equals(storyId) && v.userId.equals(userId),
      );
    const owners = data.stores.map((x) => String(x.ownerId));
    for (const c of data.storyComments) {
      if (owners.includes(String(c.userId))) continue;
      expect(watched(c.storyId, c.userId)).toBe(true);
    }
    for (const l of data.storyCommentLikes) {
      const id = new Types.ObjectId(l.voter.replace("user:", ""));
      expect(watched(l.storyId, id)).toBe(true);
    }
  });

  it("only picks a style the product can carry", () => {
    const plain = { onSale: false, few: false, rated: false, fresh: false };
    expect(styleFor(plain, 0.99)).toBe("spotlight");
    expect(styleFor({ ...plain, onSale: true }, 0.99)).toBe("deal");
    expect(styleFor({ ...plain, few: true }, 0.99)).toBe("few");
  });

  it("lets an admin write a batch now, even when none is due", async () => {
    const run = (jar: Jar) => send("post", "/admin/stories/generator/run", jar);
    await run(buyer).expect(403);
    // A scheduled batch first: Run now leaves its schedule as it was.
    await generateStories(Date.now());
    const nextAt = async () =>
      (
        (await get("/admin/stories/generator", admin).expect(200)).body as {
          data: { nextAt: string };
        }
      ).data.nextAt;
    const planned = await nextAt();
    const made = (r: request.Response) =>
      (r.body as { data: { made: number } }).data.made;
    const first = await run(admin).expect(200);
    expect(made(first)).toBeGreaterThan(0);
    expect(
      (first.body as { data: { status: { nextAt: string } } }).data.status
        .nextAt,
    ).toBe(planned);
    // The one it just wrote isn't due, but a run writes another, after
    // every story already live in each store, so rings open on it.
    const before = await Story.find({ auto: true }).lean();
    expect(made(await run(admin).expect(200))).toBeGreaterThan(0);
    const added = await Story.find({
      auto: true,
      _id: trusted({ $nin: before.map((s) => s._id) }),
    }).lean();
    for (const s of added) {
      for (const old of before.filter((o) => o.storeId.equals(s.storeId))) {
        expect(s.createdAt.getTime()).toBeGreaterThan(old.createdAt.getTime());
      }
    }
    expect(await nextAt()).toBe(planned);
    expect(await generateStories(Date.now() + 12 * 3_600_000)).toBe(0);
    expect(await generateStories(Date.now() + 36 * 3_600_000)).toBeGreaterThan(
      0,
    );
    // Reset restarts the countdown: 10 hours on, the next is a whole gap
    // after that, not 36 hours after the batch.
    const later = Date.now() + 36 * 3_600_000 + 10 * 3_600_000;
    await send("post", "/admin/stories/generator/reset", buyer).expect(403);
    const reset = await send(
      "post",
      "/admin/stories/generator/reset",
      admin,
    ).expect(200);
    expect((reset.body as { data: { nextAt: string } }).data.nextAt).toBe(
      await nextAt(),
    );
    const resetAt = Date.now();
    expect(Date.parse(await nextAt()) - resetAt).toBeGreaterThan(
      36 * 3_600_000 - 5_000,
    );
    expect(Date.parse(await nextAt()) - resetAt).toBeLessThanOrEqual(
      36 * 3_600_000,
    );
    expect(await generateStories(later - 24 * 3_600_000)).toBe(0);
    const status = (await get("/admin/stories/generator", admin).expect(200))
      .body as { data: { live: number } };
    expect(status.data.live).toBe(
      await Story.countDocuments({
        auto: true,
        expiresAt: trusted({ $gt: new Date() }),
      }),
    );
  });
});

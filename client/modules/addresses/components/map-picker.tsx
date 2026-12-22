"use client";

import "leaflet/dist/leaflet.css";

import {
  Gps01Icon,
  InformationCircleIcon,
  Location01Icon,
  Search01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useMutation } from "@tanstack/react-query";
import type { Map } from "leaflet";
import { useEffect, useEffectEvent, useRef, useState, type Ref } from "react";
import { toast } from "sonner";

import { Collapse } from "~/components/collapse";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { TOAST_MS } from "~/ui/sonner";
import { Spinner } from "~/ui/spinner";

import { placeAt, searchPlaces } from "../api";
import type { Place, Point } from "../types";

/** Where the map opens for someone without an address: around Iraq. */
const START = { center: { lat: 36.19, lng: 44.01 }, zoom: 6 };
const STREET_ZOOM = 17;
/** The pin rests this long before its address is looked up. */
const REST_MS = 400;

const FLOATING =
  "bg-background shadow-[0_4px_14px_-4px_rgb(15_16_18/0.2)] focus-visible:ring-ring outline-none focus-visible:ring-2";

/**
 * Puts the pin on an address (PRD §4.22): the map moves under it. By dragging,
 * by a search, or from where the person is. `onPick` gets the point at once,
 * and again with the place there once it is known.
 */
export function MapPicker({
  ref,
  point,
  near,
  invalid,
  errorId,
  onPick,
}: {
  ref?: Ref<HTMLDivElement>;
  point: Point | null;
  /** Where to open without a point. */
  near?: Point;
  invalid: boolean;
  errorId: string;
  onPick: (point: Point, place?: Place) => void;
}) {
  const t = useT("address");
  const errorText = useErrorText();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Map>(null);
  /** The point in the middle of the map, as far as we know. */
  const at = useRef(point ?? near ?? START.center);
  const lookup = useRef<AbortController>(null);
  const [found, setFound] = useState<boolean>();
  const [locating, setLocating] = useState(false);
  /** The address under the pin is being looked up. */
  const [naming, setNaming] = useState(false);
  const [query, setQuery] = useState("");
  const search = useMutation({ mutationFn: searchPlaces });

  const fail = (message: string) =>
    toast.error(message, { duration: TOAST_MS.error });

  function pick(next: Point, place?: Place) {
    at.current = next;
    lookup.current?.abort();
    setNaming(false);
    const mine = (lookup.current = new AbortController());
    onPick(next, place);
    if (place) return setFound(true);
    setTimeout(() => void lookUp(next, mine.signal), REST_MS);
  }

  async function lookUp(next: Point, signal: AbortSignal) {
    if (signal.aborted) return;
    setNaming(true);
    const place = await placeAt(next, signal).catch(() => null);
    if (signal.aborted) return;
    setNaming(false);
    setFound(place !== null);
    if (place) onPick(next, place);
  }

  /** The map follows; `at` is set first, so its `moveend` changes nothing. */
  function goTo(next: Point, place?: Place) {
    pick(next, place);
    map.current?.setView(next, STREET_ZOOM);
  }

  const settle = useEffectEvent((moved: Map) => {
    const off = moved
      .latLngToContainerPoint(at.current)
      .distanceTo(moved.getSize().divideBy(2));
    // Not a move: a zoom, or the map following `goTo`.
    if (off < 2) return;
    const { lat, lng } = moved.getCenter().wrap();
    pick({ lat, lng });
  });
  const firstZoom = useEffectEvent(() =>
    point ? STREET_ZOOM : near ? 13 : START.zoom,
  );

  useEffect(() => {
    let gone = false;
    // It needs `window` as it loads.
    void import("leaflet").then(({ default: L }) => {
      if (gone || !box.current) return;
      const made = L.map(box.current, {
        attributionControl: false,
        zoomControl: false,
        // The pin stays put while zooming.
        scrollWheelZoom: "center",
        doubleClickZoom: "center",
        touchZoom: "center",
        worldCopyJump: true,
      }).setView(at.current, firstZoom());
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(made);
      made.on("moveend", () => settle(made));
      map.current = made;
    });
    return () => {
      gone = true;
      lookup.current?.abort();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  function locate() {
    if (locating) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        goTo({ lat: coords.latitude, lng: coords.longitude });
      },
      () => {
        setLocating(false);
        fail(t("locationFailed"));
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  // Only when asked: OpenStreetMap allows no search on every key.
  function find() {
    const q = query.trim();
    if (q.length < 2 || search.isPending) return;
    search.mutate(q, { onError: (error) => fail(errorText(error)) });
  }

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-label={t("map")}
      aria-describedby={invalid ? errorId : undefined}
      className="shrink-0 outline-none"
    >
      <div className="relative isolate">
        <div
          className={cn(
            "bg-muted relative isolate h-[220px] overflow-hidden rounded-[14px] transition-shadow duration-200 sm:h-[240px]",
            invalid && "ring-brand ring-1",
          )}
        >
          <div
            ref={box}
            dir="ltr"
            // A sheet would follow the finger.
            data-base-ui-swipe-ignore
            className="focus-visible:ring-ring absolute inset-0 z-0 bg-transparent! outline-none focus-visible:ring-2 focus-visible:ring-inset"
          />
          <span
            aria-hidden
            className="bg-foreground/25 pointer-events-none absolute top-1/2 left-1/2 h-[5px] w-3.5 -translate-1/2 rounded-full"
          />
          <Icon
            icon={Location01Icon}
            size={40}
            className="text-background [&>path:first-of-type]:fill-brand pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[92%] drop-shadow-[0_4px_6px_rgb(15_16_18/0.3)]"
          />
          <span
            aria-hidden
            className={cn(
              "bg-background text-muted-foreground pointer-events-none absolute top-1/2 left-1/2 mt-2.5 grid size-6 -translate-x-1/2 place-items-center rounded-full shadow-[0_1px_3px_rgb(15_16_18/0.2)] transition-transform duration-200",
              !naming && "scale-0",
            )}
          >
            <Spinner size={14} idle={!naming} />
          </span>
          <span className="bg-background/90 text-ink-hover pointer-events-none absolute start-3 bottom-3 flex h-7 items-center rounded-lg px-2.5 text-xs font-medium max-sm:hidden">
            {t("dragHint")}
          </span>
          <button
            type="button"
            onClick={locate}
            aria-busy={locating || undefined}
            className={cn(
              FLOATING,
              "hover:bg-muted absolute end-3 bottom-6 flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium transition-colors duration-200",
            )}
          >
            <Ripple />
            {locating ? (
              <Spinner size={16} />
            ) : (
              <Icon icon={Gps01Icon} size={16} />
            )}
            {t("useLocation")}
          </button>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            dir="ltr"
            className="bg-background/80 text-muted-foreground absolute end-0 bottom-0 rounded-ss-md px-1.5 text-[10px] leading-4"
          >
            © OpenStreetMap
          </a>
        </div>
        <div
          className="absolute inset-x-3 top-3"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              search.reset();
            }
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !search.data) return;
            // Closes the results, not the dialog.
            event.stopPropagation();
            search.reset();
          }}
        >
          <div
            className={cn(
              FLOATING,
              "has-[input:focus-visible]:ring-foreground flex h-11 items-center rounded-[10px] pe-3 transition-shadow duration-200 has-[input:focus-visible]:ring-1",
            )}
          >
            <button
              type="button"
              aria-label={t("search")}
              onClick={find}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring relative grid size-11 shrink-0 place-items-center rounded-[10px] transition-colors duration-200 outline-none focus-visible:ring-2"
            >
              <Ripple />
              {search.isPending ? (
                <Spinner size={18} />
              ) : (
                <Icon icon={Search01Icon} size={18} />
              )}
            </button>
            <input
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              maxLength={200}
              aria-label={t("searchHint")}
              placeholder={t("searchHint")}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (search.data) search.reset();
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                // The form around it must not be sent.
                event.preventDefault();
                find();
              }}
              className="placeholder:text-faint h-full min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
            />
          </div>
          <div
            role="status"
            // Keeps the field focused, so the results stay for the click.
            onMouseDown={(event) => event.preventDefault()}
            className={cn(
              "bg-popover mt-1.5 rounded-xl",
              search.data && "shadow-float",
            )}
          >
            <Collapse show={!!search.data}>
              {search.data?.length === 0 ? (
                <p className="text-muted-foreground px-4 py-3.5 text-sm">
                  {t("noPlace")}
                </p>
              ) : (
                <ul className="p-1.5">
                  {search.data?.map((place) => (
                    <li key={`${place.location.lat},${place.location.lng}`}>
                      <button
                        type="button"
                        onClick={() => {
                          goTo(place.location, place);
                          search.reset();
                        }}
                        className="hover:bg-muted focus-visible:bg-muted relative flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-start text-sm transition-colors duration-150 outline-none"
                      >
                        <Ripple />
                        <Icon
                          icon={Location01Icon}
                          size={18}
                          className="text-faint"
                        />
                        <bdi className="line-clamp-2 leading-[1.35]">
                          {place.name}
                        </bdi>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Collapse>
          </div>
        </div>
      </div>
      <div role="status">
        <Collapse show={found !== undefined}>
          <p
            className={cn(
              "flex items-start gap-2 pt-2.5 text-[13px] leading-[1.45]",
              found ? "text-good" : "text-muted-foreground",
            )}
          >
            <Icon
              icon={found ? Tick02Icon : InformationCircleIcon}
              size={16}
              className="mt-px"
            />
            {t(found ? "pinned" : "notFound")}
          </p>
        </Collapse>
      </div>
    </div>
  );
}

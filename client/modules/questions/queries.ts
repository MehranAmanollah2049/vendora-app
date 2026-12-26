import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api, readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { rememberVotes, useVote } from "~/modules/reviews/queries";

import type { Answer, OwnQuestions, Question, QuestionsMeta } from "./types";

export const questionKeys = {
  product: (productId: string) => ["questions", "product", productId] as const,
  answers: (questionId: string) =>
    ["questions", "answers", questionId] as const,
  own: (productId: string) => ["questions", "own", productId] as const,
};

/** Posts come in the page's language: their queries end with it, and the keys
 * above match every language. */
const useOwnKey = (productId: string) => [
  ...questionKeys.own(productId),
  useLocale(),
];

/** A product's questions, the newest first, each with its first answers. */
export function useProductQuestions(productId: string) {
  return useInfiniteQuery({
    queryKey: [...questionKeys.product(productId), useLocale()],
    queryFn: ({ pageParam, signal }) =>
      api.list<Question, QuestionsMeta>(
        `/products/${productId}/questions${pageParam ? `?cursor=${pageParam}` : ""}`,
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

/** The answers after the ones a question came with, once asked for. */
export function useMoreAnswers(question: Question, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...questionKeys.answers(question.id), useLocale()],
    queryFn: ({ pageParam, signal }) =>
      api.list<Answer, { nextCursor: string | null }>(
        `/questions/${question.id}/answers?cursor=${pageParam}`,
        { signal },
      ),
    initialPageParam: question.answersCursor ?? "",
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    enabled: enabled && question.answersCursor !== null,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

const isMember = () => readCookie("csrf_token") !== undefined;

/** The person's own questions and answers on a product, and their votes. */
export function useOwnQuestions(productId: string) {
  return useQuery({
    queryKey: useOwnKey(productId),
    queryFn: async ({ signal }) =>
      rememberVotes(
        await api.get<OwnQuestions>(`/products/${productId}/questions/me`, {
          signal,
        }),
      ),
    enabled: isMember,
    meta: PERSONAL,
  });
}

/** Asks about the product, or answers one of its questions. */
export function usePost(productId: string) {
  const changed = useQuestionsChanged(productId);
  return useMutation({
    mutationFn: ({ questionId, body }: { questionId?: string; body: string }) =>
      // An admin's is `approved` at once (PRD §1.1).
      api.post<{ id: string; status: "pending" | "approved" }>(
        questionId
          ? `/questions/${questionId}/answers`
          : `/products/${productId}/questions`,
        { body },
      ),
    onSettled: changed,
  });
}

/** Changes the person's question or answer: it goes back up for review. */
export function useEditPost(productId: string) {
  const changed = useQuestionsChanged(productId);
  return useMutation({
    mutationFn: ({
      kind,
      id,
      body,
    }: {
      kind: "question" | "answer";
      id: string;
      body: string;
    }) =>
      api.patch<{ id: string; status: "pending" | "approved" }>(
        `/${kind}s/${id}`,
        { body },
      ),
    onSettled: changed,
  });
}

export function useDeletePost(productId: string) {
  const changed = useQuestionsChanged(productId);
  return useMutation({
    mutationFn: ({ kind, id }: { kind: "question" | "answer"; id: string }) =>
      api.delete(`/${kind}s/${id}`),
    onSettled: changed,
  });
}

function useQuestionsChanged(productId: string) {
  const client = useQueryClient();
  return () =>
    Promise.all(
      [
        questionKeys.product(productId),
        questionKeys.own(productId),
        ["questions", "answers"],
        // Account → Reviews & questions.
        ["reviews", "mine"],
        // The seller panel's Reviews & questions.
        ["seller", "posts"],
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
}

/** The like and the dislike of a question or an answer. */
export function useQuestionVote(
  productId: string,
  target: "question" | "answer",
  post: Pick<Question, "id" | "likes" | "dislikes">,
) {
  const own = useOwnQuestions(productId);
  return useVote(target, post, useOwnKey(productId), own.data);
}

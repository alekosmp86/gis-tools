"use client";

import { useEffect, useRef, useState } from "react";
import type { LocalidadCandidate, LocalidadCandidatesReply, LocalidadNameRef } from "../../../jobs/localidades-mdm/types";
import type { LocalidadesMdmCandidatesRequest } from "../../shared/clientTypes";
import type { RoutineJobsClient } from "../../shared/routineJobsClient";
import { LOCALIDADES_CHOICES_FAILED } from "../localidadesMdmTexts";

export interface LocalidadCandidatesState {
  candidates: LocalidadCandidate[];
  eligible: LocalidadNameRef[];
  loading: boolean;
  error: string | null;
  retry: () => void;
}

interface SettledCandidates {
  reply: LocalidadCandidatesReply | null;
  error: string | null;
}

const NO_REPLY: LocalidadCandidatesReply = { candidates: [], eligible: [] };
const NO_RETRY = (): void => undefined;

const messageOf = (error: unknown): string => (error instanceof Error && error.message !== "" ? error.message : LOCALIDADES_CHOICES_FAILED);

/**
 * The places that can be chosen and the rows that need a code. Each request is read once per epoch and retry count, and its reply kept:
 * returning to an identical request shows the kept reply at once, with no spinner and no second read. The epoch changes after a
 * successful load, a reset or a connection change, so those replies are never reused. A new request shows the loading state from its
 * first render until its reply or error arrives.
 */
export function useLocalidadCandidates(
  client: RoutineJobsClient,
  request: LocalidadesMdmCandidatesRequest | null,
  epoch: string
): LocalidadCandidatesState {
  const [settledByKey, setSettledByKey] = useState<Record<string, SettledCandidates>>({});
  const [attempt, setAttempt] = useState(0);
  const requestKey = request === null ? null : JSON.stringify(request);
  const attemptKey = requestKey === null ? null : `${epoch}|${attempt}|${requestKey}`;
  const settledRef = useRef(settledByKey);

  useEffect(() => {
    settledRef.current = settledByKey;
  }, [settledByKey]);

  useEffect(() => {
    if (requestKey === null || attemptKey === null || settledRef.current[attemptKey] !== undefined) return;
    let active = true;
    client.fetchLocalidadCandidates(JSON.parse(requestKey) as LocalidadesMdmCandidatesRequest).then(
      (reply) => {
        if (active) setSettledByKey((previous) => ({ ...previous, [attemptKey]: { reply, error: null } }));
      },
      (error: unknown) => {
        if (active) setSettledByKey((previous) => ({ ...previous, [attemptKey]: { reply: null, error: messageOf(error) } }));
      }
    );
    return () => {
      active = false;
    };
  }, [client, requestKey, attemptKey]);

  const retry = () => setAttempt((current) => current + 1);
  if (attemptKey === null) return { ...NO_REPLY, loading: false, error: null, retry: NO_RETRY };
  const settled = settledByKey[attemptKey];
  if (settled === undefined) return { ...NO_REPLY, loading: true, error: null, retry };
  return { ...(settled.reply ?? NO_REPLY), loading: false, error: settled.error, retry };
}

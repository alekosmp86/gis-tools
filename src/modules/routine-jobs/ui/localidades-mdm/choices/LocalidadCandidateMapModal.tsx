"use client";

import React, { useCallback, useMemo, useRef } from "react";
import type { Geometry } from "geojson";
import { MAP_SECTION_TYPE } from "@/core/constants/mapConstants";
import { Modal } from "@/ui-kit/components/Modal";
import type { LocalidadCandidate } from "../../../jobs/localidades-mdm/types";
import { OutlineMapView } from "../../shared/map/OutlineMapView";
import { OUTLINE_ROLE, type OutlineFeature } from "../../shared/map/outlineTypes";
import { useOutlineMapFeatures } from "../../shared/map/useOutlineMapFeatures";
import { LOCALIDADES_CHOICE_MAP_EMPTY } from "../localidadesMdmTexts";
import styles from "./LocalidadChoices.module.css";

const MAP_SCOPE = "localidades-mdm-candidate";
const NO_OUTLINE_SELECTED = null;
const NO_DATA = "sin dato";

export interface CandidateRef {
  source: LocalidadCandidate["source"];
  id: string;
}

export interface LocalidadCandidateMapModalProps {
  candidate: LocalidadCandidate;
  fetchGeometry: (candidate: CandidateRef) => Promise<Geometry>;
  onClose: () => void;
}

const titleOf = (candidate: LocalidadCandidate): string => candidate.name ?? `${NO_DATA} (${candidate.code})`;

/** The shape of one chosen candidate, drawn on the shared outline map. */
export function LocalidadCandidateMapModal({ candidate, fetchGeometry, onClose }: LocalidadCandidateMapModalProps) {
  const items = useMemo<CandidateRef[]>(() => [{ source: candidate.source, id: candidate.id }], [candidate.source, candidate.id]);
  const pending = useRef<{ key: string; geometry: Promise<Geometry> } | null>(null);
  const geometryOf = useCallback(
    (reference: CandidateRef): Promise<Geometry> => {
      const key = `${reference.source}:${reference.id}`;
      if (pending.current?.key !== key) {
        const geometry = fetchGeometry(reference).catch((error: unknown) => {
          if (pending.current?.geometry === geometry) pending.current = null;
          throw error;
        });
        pending.current = { key, geometry };
      }
      return pending.current.geometry;
    },
    [fetchGeometry]
  );
  const fetchOutlines = useCallback(
    async (requested: CandidateRef[]): Promise<OutlineFeature[]> => {
      const [reference] = requested;
      if (reference === undefined) return [];
      const geometry = await geometryOf(reference);
      return [{ itemIndex: 0, role: OUTLINE_ROLE.NEW, label: titleOf(candidate), geometry }];
    },
    [candidate, geometryOf]
  );
  const map = useOutlineMapFeatures(items, MAP_SCOPE, fetchOutlines);
  const title = titleOf(candidate);
  return (
    <Modal title={title} onClose={onClose}>
      <div className={styles.mapFrame}>
        <OutlineMapView
          map={map}
          outlines={[{ label: title, mapType: MAP_SECTION_TYPE.LOCALITY_CANDIDATE }]}
          title={title}
          emptyMessage={LOCALIDADES_CHOICE_MAP_EMPTY}
          selectedOutlineIndex={NO_OUTLINE_SELECTED}
          onSelectOutline={() => undefined}
        />
      </div>
    </Modal>
  );
}

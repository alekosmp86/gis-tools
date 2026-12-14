"use client";

import React from "react";
import { TABLE_ROLES_BY_STAGE, LOCALIDADES_MDM_TABLE_ROLE, type LocalidadesMdmStage, type LocalidadesMdmTableRole } from "../../../jobs/localidades-mdm/constants";
import {
  LOCALIDADES_REFRESH_ONLY_NOTE,
  LOCALIDADES_ROLE_TITLES,
  LOCALIDADES_TABLES_NOTE,
  LOCALIDADES_UNMAPPED_TABLES_NOTE,
  LOCALIDADES_UNMAPPED_VIEWS_NOTE,
} from "../localidadesMdmTexts";
import { SlotTablesStep, type SlotCopy, type SlotTablesStepProps } from "../../shared/steps/SlotTablesStep";

type CopyFields = Omit<SlotCopy<LocalidadesMdmTableRole, LocalidadesMdmTableRole>, "key" | "role" | "title">;

const COPY_BY_ROLE: Record<LocalidadesMdmTableRole, CopyFields> = {
  [LOCALIDADES_MDM_TABLE_ROLE.STAGING]: { note: LOCALIDADES_TABLES_NOTE, tableLabel: "Tabla de staging de localidades MDM" },
  [LOCALIDADES_MDM_TABLE_ROLE.FINAL]: {
    note: "Tabla final de localidades: en la etapa 1 recibe altas y cambios; en la etapa 2 solo se lee.",
    tableLabel: "Tabla final de localidades MDM",
  },
  [LOCALIDADES_MDM_TABLE_ROLE.SIN_MAPEO]: { note: LOCALIDADES_UNMAPPED_TABLES_NOTE, tableLabel: "Tabla de localidades sin mapeo" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_OFICIAL]: { note: LOCALIDADES_UNMAPPED_VIEWS_NOTE, tableLabel: "Vista con geometría oficial" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_NO_OFICIAL]: { note: LOCALIDADES_UNMAPPED_VIEWS_NOTE, tableLabel: "Vista con geometría no oficial" },
  [LOCALIDADES_MDM_TABLE_ROLE.UNIDADES]: {
    note: "Fuente de geometría oficial (INE). Solo lectura.",
    tableLabel: "Unidades territoriales",
  },
  [LOCALIDADES_MDM_TABLE_ROLE.CORREO]: { note: "Fuente de geometría de respaldo (Correo). Solo lectura.", tableLabel: "Localidades Correo" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_UNIFICADA]: { note: LOCALIDADES_REFRESH_ONLY_NOTE, tableLabel: "Vista unificada de localidades MDM" },
  [LOCALIDADES_MDM_TABLE_ROLE.VIEW_FULL]: { note: LOCALIDADES_REFRESH_ONLY_NOTE, tableLabel: "Vista completa de localidades MDM" },
};

const copiesOf = (stage: LocalidadesMdmStage): SlotCopy<LocalidadesMdmTableRole, LocalidadesMdmTableRole>[] =>
  TABLE_ROLES_BY_STAGE[stage].map((role) => ({
    key: role,
    role,
    title: LOCALIDADES_ROLE_TITLES[role],
    ...COPY_BY_ROLE[role],
  }));

export type LocalidadesMdmTablesStepProps = Omit<
  SlotTablesStepProps<LocalidadesMdmTableRole, LocalidadesMdmTableRole>,
  "copies" | "footer"
> & {
  stage: LocalidadesMdmStage;
};

export const LocalidadesMdmTablesStep: React.FC<LocalidadesMdmTablesStepProps> = ({ stage, ...props }) => (
  <SlotTablesStep {...props} copies={copiesOf(stage)} />
);

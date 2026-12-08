"use client";

import React from "react";
import { Layers } from "lucide-react";
import { SearchableSelect } from "@/ui-kit/components/SearchableSelect";
import { useDbCatalogPickers } from "@/ui-kit/hooks/useDbCatalogPickers";
import type { ClientConnection } from "../../shared/clientTypes";
import { PLAN_FTTH_SCHEMA_LABEL, PLAN_FTTH_SCHEMA_PLACEHOLDER } from "../planFtthTexts";

export interface PlanFtthSchemaFieldProps {
  connection: ClientConnection;
  schema: string;
  onSchemaChange: (schema: string) => void;
}

const SchemaPicker: React.FC<PlanFtthSchemaFieldProps> = ({ connection, schema, onSchemaChange }) => {
  const { schemas } = useDbCatalogPickers({ ...connection, schema_name: schema, table_name: "" });
  return (
    <SearchableSelect
      label={PLAN_FTTH_SCHEMA_LABEL}
      icon={Layers}
      value={schema}
      placeholder={PLAN_FTTH_SCHEMA_PLACEHOLDER}
      options={schemas.options}
      notice={schemas.notice}
      disabledHint={schemas.disabledHint}
      onOpenChange={schemas.onOpenChange}
      onSelect={onSchemaChange}
    />
  );
};

/** Keyed by the connection so a new host, port, database, user or password starts a fresh catalog list. */
export const PlanFtthSchemaField: React.FC<PlanFtthSchemaFieldProps> = (props) => {
  const { host, port, db_name, user, password } = props.connection;
  const connectionKey = [host, port, db_name, user, password].join("\u0000");
  return <SchemaPicker key={connectionKey} {...props} />;
};

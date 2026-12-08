export interface XmlNode {
  name: string;
  text: string;
  children: XmlNode[];
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const ENTITY_PATTERN = /&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g;
const MAX_CODE_POINT = 0x10ffff;
const MALFORMED_MESSAGE = "El archivo no es un KML válido";

const malformed = (detail: string): Error => new Error(`${MALFORMED_MESSAGE}: ${detail}.`);

const localNameOf = (rawName: string): string => rawName.slice(rawName.lastIndexOf(":") + 1);

function decodeEntity(match: string, body: string): string {
  const codePoint = body.startsWith("#x")
    ? Number.parseInt(body.slice(2), 16)
    : body.startsWith("#")
      ? Number(body.slice(1))
      : Number.NaN;
  if (Number.isNaN(codePoint)) return NAMED_ENTITIES[body] ?? match;
  return codePoint <= MAX_CODE_POINT ? String.fromCodePoint(codePoint) : match;
}

const decodeText = (raw: string): string => raw.replace(ENTITY_PATTERN, decodeEntity);

function findIndexOrThrow(xml: string, token: string, from: number, detail: string): number {
  const index = xml.indexOf(token, from);
  if (index === -1) throw malformed(detail);
  return index;
}

function findDoctypeEnd(xml: string, from: number): number {
  let depth = 0;
  for (let index = from; index < xml.length; index += 1) {
    const char = xml[index];
    if (char === "[") depth += 1;
    else if (char === "]") depth -= 1;
    else if (char === ">" && depth === 0) return index;
  }
  throw malformed("declaración DOCTYPE sin cerrar");
}

function findTagEnd(xml: string, from: number): number {
  let quote: string | null = null;
  for (let index = from; index < xml.length; index += 1) {
    const char = xml[index];
    if (quote !== null) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === ">") {
      return index;
    }
  }
  throw malformed("etiqueta sin cerrar");
}

interface ParseState {
  readonly stack: XmlNode[];
}

const current = (state: ParseState): XmlNode => state.stack[state.stack.length - 1];

function openElement(state: ParseState, xml: string, start: number): number {
  const end = findTagEnd(xml, start + 1);
  const selfClosing = xml[end - 1] === "/";
  const rawName = /^[^\s/>]+/.exec(xml.slice(start + 1, end))?.[0];
  if (rawName === undefined) throw malformed("etiqueta sin nombre");
  const node: XmlNode = { name: localNameOf(rawName), text: "", children: [] };
  current(state).children.push(node);
  if (!selfClosing) state.stack.push(node);
  return end + 1;
}

function closeElement(state: ParseState, xml: string, start: number): number {
  const end = findIndexOrThrow(xml, ">", start, "etiqueta de cierre sin terminar");
  const name = localNameOf(xml.slice(start + 2, end).trim());
  const open = state.stack.pop();
  if (open === undefined || state.stack.length === 0 || open.name !== name) {
    throw malformed(`la etiqueta ${name} no coincide con su apertura`);
  }
  return end + 1;
}

function readMarkup(state: ParseState, xml: string, start: number): number {
  if (xml.startsWith("<!--", start)) return findIndexOrThrow(xml, "-->", start + 4, "comentario sin cerrar") + 3;
  if (xml.startsWith("<![CDATA[", start)) {
    const end = findIndexOrThrow(xml, "]]>", start + 9, "sección CDATA sin cerrar");
    current(state).text += xml.slice(start + 9, end);
    return end + 3;
  }
  if (xml.startsWith("<?", start)) return findIndexOrThrow(xml, "?>", start + 2, "instrucción de proceso sin cerrar") + 2;
  if (xml.startsWith("<!", start)) return findDoctypeEnd(xml, start + 2) + 1;
  if (xml.startsWith("</", start)) return closeElement(state, xml, start);
  return openElement(state, xml, start);
}

export function parseXmlTree(xml: string): XmlNode {
  const root: XmlNode = { name: "", text: "", children: [] };
  const state: ParseState = { stack: [root] };
  let position = 0;
  while (position < xml.length) {
    const lt = xml.indexOf("<", position);
    if (lt === -1) {
      current(state).text += decodeText(xml.slice(position));
      break;
    }
    if (lt > position) current(state).text += decodeText(xml.slice(position, lt));
    position = readMarkup(state, xml, lt);
  }
  if (state.stack.length !== 1) throw malformed(`la etiqueta ${current(state).name} no se cierra`);
  return root;
}

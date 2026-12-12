// Collection names, zod schemas, the types inferred from them, validate(collection, doc) and validateCheckValue(id, value).
export {
  CHECK_VALUE_SCHEMAS,
  COLLECTION_SCHEMAS,
  CONNECTION_KINDS,
  LESSON_FORMATS,
  OPTIONAL_COLLECTIONS,
  RIDDLE_MAX_CHARS,
  RULE_KINDS,
  RULE_SCHEMAS,
  STORE_COLLECTIONS,
  recurrenceRuleSchema,
  type CheckValueId,
  type CollectionDoc,
  type CollectionName,
  type Connection,
  type RecurrenceRule,
  type Riddle,
  type RuleKind,
  type StoreCollection,
} from "./lib/schemas.ts";
export { ruleError, validate, validateCheckValue } from "./lib/validate.ts";
export { newUlid } from "./lib/ulid.ts";

import { test } from "node:test";
import assert from "node:assert/strict";
import { canPerform, isModAction, MOD_ACTIONS } from "../lib/permissions.ts";

test("anonymous and unknown roles can do nothing", () => {
  for (const a of MOD_ACTIONS) { assert.equal(canPerform(null, a), false); assert.equal(canPerform(undefined, a), false); }
});
test("moderators can moderate but not change settings or reverse decisions", () => {
  assert.equal(canPerform("moderator", "hide"), true);
  assert.equal(canPerform("moderator", "filter_save"), true);
  assert.equal(canPerform("moderator", "setting_set"), false);
  assert.equal(canPerform("moderator", "reverse_decision"), false);
  assert.equal(canPerform("moderator", "freeze_edition"), false);
  assert.equal(canPerform("moderator", "import_verses"), false);
  assert.equal(canPerform("admin", "import_verses"), true);
  assert.equal(canPerform("moderator", "start_edition"), false);
  assert.equal(canPerform("moderator", "feature"), true);
  assert.equal(canPerform("moderator", "hide_reaction"), true);
});
test("admins can do everything", () => {
  for (const a of MOD_ACTIONS) assert.equal(canPerform("admin", a), true);
});
test("unknown actions are refused even for admins", () => {
  assert.equal(isModAction("drop_database"), false);
  assert.equal(canPerform("admin", "drop_database"), false);
});

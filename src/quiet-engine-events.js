// @ts-check
/**
 * The engine notes which event is being sent in a Map, adding and removing the name every time. Emptying and refilling
 * that Map makes it a new table every few events, and those tables pile up in long-lived memory until a long collection
 * (aerobeat-web-assembly-66iaw). This stand-in keeps each name and only blanks its value, so nothing is made per event.
 * It answers has/get/set/delete and iteration as the Map does; the engine only ever stores arrays in it.
 */
class ActiveEvents {
  /** @type {Map<string, unknown[] | undefined>} */
  names = new Map();
  /** @param {string} name */
  has(name) { return this.names.get(name) !== undefined; }
  /** @param {string} name */
  get(name) { return this.names.get(name); }
  /** @param {string} name @param {unknown[]} callbacks */
  set(name, callbacks) { this.names.set(name, callbacks); return this; }
  /** @param {string} name */
  delete(name) { if (this.names.get(name) === undefined) return false; this.names.set(name, undefined); return true; }
  *[Symbol.iterator]() { for (const entry of this.names) if (entry[1] !== undefined) yield entry; }
}
/** Use it on one engine event source. Safe while that source is sending, and when called again. @param {object | null | undefined} engineSource */
export function quietEngineEvents(engineSource) {
  const source = /** @type {{_callbackActive?: unknown} | null | undefined} */ (engineSource);
  const active = source?._callbackActive;
  if (!source || !(active instanceof Map)) return;
  const quiet = new ActiveEvents();
  for (const [name, callbacks] of active) quiet.set(name, callbacks);
  source._callbackActive = quiet;
}

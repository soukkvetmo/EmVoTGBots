import type { Block, BlockId, BotScenario } from "../schema";
import { mapTargets, UNSET } from "./blocks";

export type ScenarioAction =
  | { type: "rename"; name: string }
  | { type: "add"; id: BlockId; block: Block }
  | { type: "update"; id: BlockId; block: Block }
  | { type: "duplicate"; id: BlockId; newId: BlockId }
  | { type: "remove"; id: BlockId }
  | { type: "replace"; scenario: BotScenario };

export function scenarioReducer(
  state: BotScenario,
  action: ScenarioAction,
): BotScenario {
  switch (action.type) {
    case "rename":
      return { ...state, name: action.name };
    case "add":
    case "update":
      return { ...state, blocks: { ...state.blocks, [action.id]: action.block } };
    case "duplicate": {
      const source = state.blocks[action.id];
      if (!source || source.type === "start") return state;
      const copy = structuredClone(source);
      if (copy.position) {
        copy.position = { x: copy.position.x + 32, y: copy.position.y + 32 };
      }
      // Копия встаёт сразу после оригинала.
      const entries = Object.entries(state.blocks).flatMap(
        ([id, block]): [string, Block][] =>
          id === action.id
            ? [[id, block], [action.newId, copy]]
            : [[id, block]],
      );
      return { ...state, blocks: Object.fromEntries(entries) };
    }
    case "remove": {
      if (action.id === state.startBlockId) return state;
      const entries = Object.entries(state.blocks)
        .filter(([id]) => id !== action.id)
        .map(([id, block]) => [
          id,
          mapTargets(block, (t) => (t === action.id ? UNSET : t)),
        ]);
      return { ...state, blocks: Object.fromEntries(entries) };
    }
    case "replace":
      return action.scenario;
  }
}

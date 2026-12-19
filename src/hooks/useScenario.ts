import type { BotScenario } from "../schema";
import { useEffect, useReducer, useState } from "react";
import { scenarioReducer } from "../lib/scenarioReducer";
import { loadProject, saveProject } from "../lib/storage";

export function useScenario() {
  const [initial] = useState(loadProject);
  const [scenario, dispatch] = useReducer(scenarioReducer, initial.scenario);
  const [saved, setSaved] = useState(true);

  // Растёт при замене проекта, чтобы редактор и чат начали с чистого листа.
  const [revision, setRevision] = useState(0);
  const replace = (next: BotScenario) => {
    dispatch({ type: "replace", scenario: next });
    setRevision((r) => r + 1);
  };

  useEffect(() => {
    setSaved(saveProject(scenario));
  }, [scenario]);

  return { scenario, dispatch, replace, revision, saved, loadWarning: initial.warning };
}

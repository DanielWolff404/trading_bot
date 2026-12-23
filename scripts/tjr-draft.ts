import { initializeTjr } from "../src/lib/learning/tjr-store";
initializeTjr()
  .then((draft) => console.log(draft.name, draft.ruleVersions))
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });

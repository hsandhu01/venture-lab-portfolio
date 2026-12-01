import { evaluateScenario } from './engine/runtime.mjs';
self.onmessage = ({ data }) => {
  try { self.postMessage({ result: evaluateScenario(data.scenario, data.count) }); }
  catch (error) { self.postMessage({ error: error.message }); }
};

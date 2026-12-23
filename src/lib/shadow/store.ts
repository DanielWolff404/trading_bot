import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { portfolio, type Book, type Decision } from "./engine";
export const root = ".local/shadow/";
export function restore(path = root) {
  mkdirSync(path, { recursive: true });
  const file = readdirSync(path)
    .filter((x) => /^forward-\d{4}-\d\d-\d\d\.json$/.test(x))
    .sort()
    .pop();
  return file
    ? (JSON.parse(readFileSync(path + file, "utf8")) as {
        book: Book;
        log: Decision[];
      })
    : { book: portfolio(), log: [] as Decision[] };
}
export function commit(state: ReturnType<typeof restore>, path = root) {
  const file = path + "forward-" + state.book.day + ".json";
  const temp = file + "." + process.pid + ".tmp";
  writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
  renameSync(temp, file);
}

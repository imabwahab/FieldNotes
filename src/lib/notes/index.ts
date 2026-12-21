/**
 * The note model, server side. Client components should import types from
 * "@/lib/notes/types" instead, which carries no server code.
 */

export * from "./types";
export { ROOT_FOLDER } from "../repo-paths";
export { decodeParam } from "./repo";
export { getLibraries, getFolder, getNote, getNoteNeighbors, getNoteRefs } from "./loaders";
export { noteExcerpt } from "./parse";
export { getSearchIndex, searchNoteText } from "./search";

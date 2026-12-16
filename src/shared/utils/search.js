// Escapes characters that have a special meaning in a search pattern.
export function escapeSearchTerm(value) {
  return String(value).replace(/[\\%,()_]/g, '\\$&')
}

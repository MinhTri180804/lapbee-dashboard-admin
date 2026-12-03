import styles from './DataTree.module.css';

/** Containers nested deeper than this show "…" instead of their content. */
export const MAX_DEPTH = 6;
/** Entries shown per object or array; the rest are counted as "… (+N)". */
export const MAX_ENTRIES = 200;

type Entry = { key: string; value: unknown };

function entriesOf(value: object): Entry[] {
  if (Array.isArray(value)) {
    return value.map((v: unknown, i) => ({ key: `[${String(i)}]`, value: v }));
  }
  return Object.entries(value).map(([key, v]: [string, unknown]) => ({ key, value: v }));
}

function primitiveText(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  return '';
}

function Node({ value, depth }: { value: unknown; depth: number }) {
  if (value !== null && typeof value === 'object') {
    if (depth >= MAX_DEPTH) return <span className={styles.scalar}>…</span>;
    const entries = entriesOf(value);
    if (entries.length === 0) {
      return <span className={styles.scalar}>{Array.isArray(value) ? '[]' : '{}'}</span>;
    }
    return (
      <ul className={styles.list}>
        {entries.slice(0, MAX_ENTRIES).map((e) => (
          <li key={e.key} className={styles.item}>
            <span className={styles.key}>{e.key}</span>
            <span className={styles.sep} aria-hidden="true">
              :
            </span>
            <Node value={e.value} depth={depth + 1} />
          </li>
        ))}
        {entries.length > MAX_ENTRIES ? (
          <li className={styles.item}>
            <span className={styles.scalar}>{`… (+${String(entries.length - MAX_ENTRIES)})`}</span>
          </li>
        ) : null}
      </ul>
    );
  }
  if (typeof value === 'string') return <span className={styles.string}>{value}</span>;
  return <span className={styles.scalar}>{primitiveText(value)}</span>;
}

/**
 * The `data` of an audit entry as a key–value tree. Everything is rendered as React text
 * (textContent), so HTML in values stays text; redacted values are shown as the server sent them.
 */
export function DataTree({ value }: { value: unknown }) {
  return (
    <div className={styles.tree}>
      <Node value={value} depth={0} />
    </div>
  );
}

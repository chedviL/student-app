/** A column of the students / alumni table. */
export interface TableColumn<Person> {
  /** "balance" is computed from the tuition transactions, it is not a field of the person */
  key: keyof Person | 'balance';
  label: string;
  width?: number;
  dir?: 'ltr';
  editable?: boolean;
}

/** The filter that opens from a column title: free text, or a list with checkboxes. */
export type ColumnFilter = { label: string; options: string[] } & (
  | { kind: 'text'; value: string; onChange: (value: string) => void }
  | { kind: 'choice'; selected: Set<string>; onChange: (selected: Set<string>) => void }
);

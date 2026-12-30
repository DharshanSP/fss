export interface NavItem {
  href: string;
  label: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '#overview', label: 'Overview' },
  { href: '#numbers', label: 'Numbers' },
  { href: '#timeline', label: 'Year by year' },
  { href: '#data-notes', label: 'Data notes' },
  { href: '#method', label: 'Method' },
];

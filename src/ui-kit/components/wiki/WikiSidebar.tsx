import React from "react";
import Link from "next/link";
import styles from "./WikiSidebar.module.css";

export interface WikiSidebarItem {
  slug: string;
  title: string;
  /** Section heading shown before the first page of each run of pages with the same group. */
  group?: string | null;
  /** Slug of the parent page: the item is shown indented as a sub-page. */
  parent?: string | null;
}

export interface WikiSidebarProps {
  toolSlug: string;
  toolTitle: string;
  pages: ReadonlyArray<WikiSidebarItem>;
  currentPageSlug: string | null;
}

const groupStartsAt = (pages: ReadonlyArray<WikiSidebarItem>, index: number): boolean => {
  const group = pages[index]?.group ?? null;
  return group !== null && group !== (pages[index - 1]?.group ?? null);
};

const itemClassOf = (isChild: boolean, isCurrent: boolean): string =>
  [styles.item, isChild ? styles.child : "", isCurrent ? styles.active : ""].filter(Boolean).join(" ");

interface PageLinkProps {
  toolSlug: string;
  page: WikiSidebarItem;
  currentPageSlug: string | null;
}

const PageLink: React.FC<PageLinkProps> = ({ toolSlug, page, currentPageSlug }) => {
  const isCurrent = page.slug === currentPageSlug;
  return (
    <Link
      href={`/wiki/${toolSlug}/${page.slug}`}
      aria-current={isCurrent ? "page" : undefined}
      className={itemClassOf(Boolean(page.parent), isCurrent)}
    >
      {page.title}
    </Link>
  );
};

/** Pages of one tool, in the order given, grouped under section headings. A page with sub-pages is a collapsible section that opens while it or one of its sub-pages is the current page. */
export const WikiSidebar: React.FC<WikiSidebarProps> = ({ toolSlug, toolTitle, pages, currentPageSlug }) => {
  const topLevel = pages.filter((page) => !page.parent);
  const childrenOf = (slug: string) => pages.filter((page) => page.parent === slug);
  return (
    <nav aria-label={`Páginas de ${toolTitle}`} className={`glass-panel ${styles.sidebar}`}>
      <div className={styles.heading}>{toolTitle}</div>
      <ul className={styles.list}>
        {topLevel.map((page, index) => {
          const children = childrenOf(page.slug);
          const isOpen = page.slug === currentPageSlug || children.some((child) => child.slug === currentPageSlug);
          return (
            <React.Fragment key={page.slug}>
              {groupStartsAt(topLevel, index) && (
                <li role="presentation" className={styles.group}>
                  {page.group}
                </li>
              )}
              <li>
                {children.length === 0 ? (
                  <PageLink toolSlug={toolSlug} page={page} currentPageSlug={currentPageSlug} />
                ) : (
                  <details className={styles.section} open={isOpen}>
                    <summary className={styles.summary}>
                      <PageLink toolSlug={toolSlug} page={page} currentPageSlug={currentPageSlug} />
                    </summary>
                    <ul className={styles.list}>
                      {children.map((child) => (
                        <li key={child.slug}>
                          <PageLink toolSlug={toolSlug} page={child} currentPageSlug={currentPageSlug} />
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            </React.Fragment>
          );
        })}
      </ul>
    </nav>
  );
};

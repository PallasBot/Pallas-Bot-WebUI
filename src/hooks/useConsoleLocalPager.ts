import { useEffect, useState } from "react";
import { totalPages } from "@/utils/paginate";

/** Paging over an already loaded and filtered list; scope/filter changes start at page one. */
export function useConsoleLocalPager(total: number, resetKey: string, initialPageSize = 20) {
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [state, setState] = useState({ key: "", page: 1 });
  const lastPage = totalPages(total, pageSize);
  const page = state.key === resetKey ? Math.min(state.page, lastPage) : 1;

  useEffect(() => {
    setState(previous => previous.key !== resetKey
      ? { key: resetKey, page: 1 }
      : previous.page > lastPage ? { key: resetKey, page: lastPage } : previous);
  }, [lastPage, resetKey]);

  return {
    page,
    pageSize,
    total,
    onPageChange: (next: number) => setState({ key: resetKey, page: next }),
    onPageSizeChange: (size: number) => {
      setPageSize(size);
      setState({ key: resetKey, page: 1 });
    },
  };
}

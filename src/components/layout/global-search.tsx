"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useWorkspace } from "@/components/providers/workspace-provider";

interface SearchResultItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  href: string;
}

export function GlobalSearchTrigger() {
  const router = useRouter();
  const { selectedBranchId } = useWorkspace();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Ctrl/Cmd + K global shortcut
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery("");
      setResults([]);
      setActiveIndex(0);
    }
  }, [open]);

  // Debounced search with request cancellation
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ q: query.trim() });
        if (selectedBranchId && selectedBranchId !== "ALL") {
          qs.set("branchId", selectedBranchId);
        }
        const res = await fetch(`/api/workspace/search?${qs.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const json = await res.json();
          setResults(json.results || []);
          setActiveIndex(0);
        }
      } catch {
        // Ignore aborted searches
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, selectedBranchId]);

  function handleKeyNav(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && results[activeIndex]) {
      e.preventDefault();
      router.push(results[activeIndex].href);
      setOpen(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden sm:flex items-center gap-2 h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-muted)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
      >
        <Search className="h-3.5 w-3.5" />
        <span>Search workspace...</span>
        <kbd className="ml-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-mono font-semibold">
          Ctrl K
        </kbd>
      </button>

      <button
        type="button"
        aria-label="Search workspace"
        onClick={() => setOpen(true)}
        className="sm:hidden rounded-xl border border-[var(--border-default)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
      >
        <Search className="h-4 w-4" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-[2px] pt-20 px-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--brand-text)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyNav}
                placeholder="Search products, customers, orders, employees, vendors, journals..."
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {loading && (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--text-muted)]" />
              )}
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  Type at least 2 characters to search across your authorized modules.
                </p>
              ) : results.length === 0 && !loading ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No authorized records match &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <div className="space-y-1">
                  {results.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        router.push(item.href);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        idx === activeIndex
                          ? "bg-[var(--brand-soft)] text-[var(--text-primary)]"
                          : "hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{item.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {item.subtitle}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0">
                        {item.category}
                      </Badge>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-[10px] text-[var(--text-muted)]">
              <span>Use ↑↓ to navigate • Enter to open • Esc to close</span>
              <span>Scoped to your organization & branch</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

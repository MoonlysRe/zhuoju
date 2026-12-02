import {
  type DraftBodyFilter,
  type DraftFormFilter,
  type DraftSort
} from "./draftLibraryModel.js";

interface DraftLibraryFiltersProps {
  search: string;
  bodyFilter: DraftBodyFilter;
  formFilter: DraftFormFilter;
  sort: DraftSort;
  visibleCount: number;
  totalCount: number;
  onSearchChange: (value: string) => void;
  onBodyFilterChange: (value: DraftBodyFilter) => void;
  onFormFilterChange: (value: DraftFormFilter) => void;
  onSortChange: (value: DraftSort) => void;
}

export function DraftLibraryFilters({
  search,
  bodyFilter,
  formFilter,
  sort,
  visibleCount,
  totalCount,
  onSearchChange,
  onBodyFilterChange,
  onFormFilterChange,
  onSortChange
}: DraftLibraryFiltersProps) {
  return (
    <>
      <fieldset className="draft-library-filters">
        <legend>查找草稿</legend>
        <label>
          搜索草稿
          <input
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="标题、诗句或原始题意"
            value={search}
          />
        </label>
        <label>
          诗体
          <select
            onChange={(event) =>
              onFormFilterChange(event.target.value as DraftFormFilter)
            }
            value={formFilter}
          >
            <option value="all">全部诗体</option>
            <option value="none">无诗体</option>
            <option value="wujue">五绝</option>
            <option value="qijue">七绝</option>
            <option value="wulv">五律</option>
            <option value="qilv">七律</option>
          </select>
        </label>
        <label>
          正文状态
          <select
            onChange={(event) =>
              onBodyFilterChange(event.target.value as DraftBodyFilter)
            }
            value={bodyFilter}
          >
            <option value="all">全部</option>
            <option value="with_text">有正文</option>
            <option value="without_text">无正文</option>
          </select>
        </label>
        <label>
          排序
          <select
            onChange={(event) => onSortChange(event.target.value as DraftSort)}
            value={sort}
          >
            <option value="updated_desc">最近修改</option>
            <option value="title_asc">标题</option>
          </select>
        </label>
      </fieldset>
      <p className="draft-library-count" role="status">
        显示 {visibleCount} / {totalCount} 份草稿
      </p>
    </>
  );
}

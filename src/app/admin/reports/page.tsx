import type { Metadata } from "next";
import Link from "next/link";

import { CheckIcon, FlagIcon, InboxIcon, XIcon } from "lucide-react";

import type { AnnotationReportDto, ReportStatus } from "@/features/annotations/types";
import { toReportDto } from "@/server/database/mappers";
import { listReports } from "@/server/database/repositories/reports";

import { TableCell } from "@/components/ui/table";
import { AdminAccessNotice } from "@/features/dashboard/components/access-notice";
import { ActionButton } from "@/features/dashboard/components/action-button";
import { DataTable, DataTableRow } from "@/features/dashboard/components/data-table";
import { EmptyState, ErrorCard } from "@/features/dashboard/components/empty-state";
import { FilterBar } from "@/features/dashboard/components/filter-bar";
import { PageHeading } from "@/features/dashboard/components/page-heading";
import { Pagination } from "@/features/dashboard/components/pagination";
import { ReportStatusBadge } from "@/features/dashboard/components/status-badge";
import { dismissReportAction, resolveReportAction } from "@/app/admin/reports/actions";
import { resolveAdminAccess } from "@/features/dashboard/lib/admin-context";
import { formatNumber, formatRelativeTime, formatTimestamp } from "@/features/dashboard/lib/format";
import { reportTargetHref } from "@/features/dashboard/lib/links";
import {
  DASHBOARD_PAGE_SIZE,
  parseReportFilters,
  reportFilterParams,
  type SearchParamsRecord,
} from "@/features/dashboard/lib/query";
import { attempt } from "@/features/dashboard/lib/result";
import {
  REPORT_STATUS_LABELS,
  reportReasonLabel,
  reportTargetTypeLabel,
} from "@/features/dashboard/lib/status";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "举报 · 社区管理" };

type QueueItem = {
  report: AnnotationReportDto;
  annotationId: string | null;
};

type QueueGroup = {
  status: ReportStatus;
  items: QueueItem[];
};

/** The repository returns open reports first, so grouping runs of one status is enough. */
function groupByStatus(items: QueueItem[]): QueueGroup[] {
  const groups: QueueGroup[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.status === item.report.status) {
      last.items.push(item);
    } else {
      groups.push({ status: item.report.status, items: [item] });
    }
  }
  return groups;
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const access = await resolveAdminAccess();
  if (access.status !== "ok") return <AdminAccessNotice access={access} />;

  const filters = parseReportFilters(await searchParams);
  const pageSize = DASHBOARD_PAGE_SIZE.reports;
  const result = await attempt(() =>
    listReports(access.db, {
      status: filters.status ?? undefined,
      page: filters.page,
      pageSize,
    }),
  );

  const now = Date.now();

  return (
    <div className="flex flex-col gap-4">
      <PageHeading
        title="举报"
        description="社区举报队列，待处理的排在最前。处理举报不会自动删除内容——需要到批注详情里执行隐藏或删除。"
      />

      <FilterBar
        basePath="/admin/reports"
        fields={[
          {
            kind: "select",
            name: "status",
            label: "状态",
            value: filters.status ?? "",
            placeholder: "全部状态",
            options: Object.entries(REPORT_STATUS_LABELS).map(([value, label]) => ({
              value,
              label,
            })),
          },
        ]}
      />

      {!result.ok ? (
        <ErrorCard title="无法读取举报队列" message={result.message} />
      ) : result.data.rows.length === 0 ? (
        <EmptyState
          icon={filters.status === null ? InboxIcon : FlagIcon}
          title={filters.status === null ? "举报队列为空" : `没有${REPORT_STATUS_LABELS[filters.status]}的举报`}
          description={
            filters.status === null
              ? "社区还没有任何举报。读者在批注或评论上使用「举报」后，记录会出现在这里。"
              : "换个状态看看，或清空筛选条件。"
          }
        />
      ) : (
        <>
          {groupByStatus(
            result.data.rows.map((row) => ({
              report: toReportDto(row),
              annotationId: row.target_annotation_id,
            })),
          ).map((group) => (
            <section key={group.status} className="flex flex-col gap-2">
              <div className="flex items-baseline gap-2">
                <h2 className="text-[0.95rem] font-semibold text-fg">
                  {REPORT_STATUS_LABELS[group.status]}
                </h2>
                <ReportStatusBadge status={group.status} />
                <span className="text-[0.75rem] text-fg-subtle">
                  本页 {formatNumber(group.items.length)} 条
                </span>
              </div>

              <DataTable
                caption={`${REPORT_STATUS_LABELS[group.status]}的举报，本页 ${group.items.length} 条`}
                columns={[
                  { id: "target", label: "被举报内容" },
                  { id: "reason", label: "原因" },
                  { id: "reporter", label: "举报人" },
                  { id: "age", label: "时间", align: "right" },
                  { id: "actions", label: "操作", align: "right" },
                ]}
              >
                {group.items.map(({ report, annotationId }) => {
                  const href = reportTargetHref({
                    targetType: report.targetType,
                    targetId: report.targetId,
                    annotationId,
                  });
                  return (
                    <DataTableRow key={report.id} className="align-top">
                      <TableCell className="max-w-[26rem] whitespace-normal">
                        <div className="flex flex-wrap items-center gap-2 text-[0.7rem] text-fg-subtle">
                          <span>{reportTargetTypeLabel(report.targetType)}</span>
                          {report.target === null ? null : (
                            <span>
                              {report.target.articleSlug ?? "（文章信息缺失）"} ·{" "}
                              {report.target.status}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[0.85rem] leading-relaxed text-fg">
                          {report.target === null || report.target.excerpt === ""
                            ? "（被举报内容已不存在）"
                            : report.target.excerpt}
                        </p>
                        {report.detail !== null && report.detail !== "" ? (
                          <p className="mt-1 line-clamp-2 text-[0.75rem] leading-relaxed text-fg-muted">
                            举报补充：{report.detail}
                          </p>
                        ) : null}
                        {href !== null ? (
                          <Link
                            href={href}
                            className="mt-1 inline-block text-[0.75rem] text-accent underline-offset-4 hover:underline"
                          >
                            打开审核详情
                          </Link>
                        ) : (
                          <span className="mt-1 inline-block text-[0.72rem] text-fg-subtle">
                            无法定位详情（评论所属批注未知）
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-[0.8rem] text-fg-muted">
                        {reportReasonLabel(report.reason)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-[0.8rem] text-fg-muted">
                        {report.reporter.displayName || report.reporter.username}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right text-[0.78rem] text-fg-subtle">
                        <time
                          dateTime={report.createdAt}
                          title={formatTimestamp(report.createdAt)}
                        >
                          {formatRelativeTime(report.createdAt, now)}
                        </time>
                      </TableCell>
                      <TableCell className="text-right">
                        {report.status === "open" ? (
                          <div className="flex flex-wrap items-start justify-end gap-1.5">
                            <ActionButton
                              action={resolveReportAction}
                              fields={{ id: report.id }}
                              label="标记已处理"
                              pendingLabel="处理中…"
                              variant="secondary"
                              icon={<CheckIcon className="size-3.5" />}
                            />
                            <ActionButton
                              action={dismissReportAction}
                              fields={{ id: report.id }}
                              label="驳回"
                              pendingLabel="处理中…"
                              variant="ghost"
                              icon={<XIcon className="size-3.5" />}
                            />
                          </div>
                        ) : (
                          <span className="text-[0.78rem] text-fg-subtle">
                            {report.resolvedAt === null
                              ? "已处理"
                              : `已于 ${formatTimestamp(report.resolvedAt)} 处理`}
                          </span>
                        )}
                      </TableCell>
                    </DataTableRow>
                  );
                })}
              </DataTable>
            </section>
          ))}

          <Pagination
            page={filters.page}
            total={result.data.total}
            pageSize={pageSize}
            basePath="/admin/reports"
            params={reportFilterParams(filters)}
            label="举报"
          />
        </>
      )}

      <p className="text-[0.78rem] leading-relaxed text-fg-muted">
        处理举报只改变举报单的状态，内容本身需要在
        <Link href="/admin/annotations" className="mx-1 text-accent underline-offset-4 hover:underline">
          批注
        </Link>
        页面执行隐藏或删除。
      </p>
    </div>
  );
}

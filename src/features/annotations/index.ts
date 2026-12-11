/**
 * Public surface of the annotation feature.
 *
 * The article page only needs `AnnotationLayer`; the types are re-exported so
 * server components and the dashboard can share one import path.
 */
export { AnnotationLayer } from './components/AnnotationLayer';
export type { AnnotationLayerProps } from './components/AnnotationLayer';
export { AnnotationEmptyState } from './components/AnnotationEmptyState';
export type {
    AnnotationCommentDto,
    AnnotationDto,
    AnnotationSelector,
    AnnotationStatus,
    AnnotationThreadDto,
    AnnotationsListResponse,
    CreateAnnotationInput,
    CreateCommentInput,
    CreateReportInput,
    ReportReason,
    ReportTargetType,
    SessionUser,
} from './types';
export { ANNOTATION_LIMITS, REPORT_REASON_LABELS } from './types';

export type ProfileComponentField = 'active_hours' | 'routines' | 'courses';

export interface ActiveHoursComponentStatus {
    is_complete: boolean;
    is_blocking: false;
}

export interface RoutinesComponentStatus {
    is_complete: boolean;
    total_routines: number;
    is_blocking: false;
}

export interface CoursesComponentStatus {
    is_complete: boolean;
    total_courses: number;
    is_blocking: true;
}

export interface ProfileCompletenessComponents {
    active_hours: ActiveHoursComponentStatus;
    routines: RoutinesComponentStatus;
    courses: CoursesComponentStatus;
}

export interface ProfileMissingItem {
    field: ProfileComponentField;
    label: string;
    is_blocking: boolean;
    message: string;
}

export interface ProfileCompletenessResponse {
    statusCode: 200;
    message: string;
    is_profile_complete: boolean;
    can_access_features: boolean;
    components: ProfileCompletenessComponents;
    missing_items: ProfileMissingItem[];
}

export interface GuardMissingDataItem {
    field: 'courses';
    label: string;
    reason: string;
}

export interface ProfileIncompleteForbiddenResponse {
    statusCode: 403;
    message: string;
    missing_data: GuardMissingDataItem[];
    error: 'Forbidden';
}
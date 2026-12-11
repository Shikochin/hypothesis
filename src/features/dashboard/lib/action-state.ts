/**
 * Return value shared by every dashboard server action.
 *
 * Client components consume it with `useActionState`, so the message is
 * serialisable text and is announced through `aria-live`. Actions never throw
 * for expected problems (bad id, permission denied, already handled): an
 * expected failure is a value the UI can render next to the button.
 */

export type ActionState = {
    status: 'idle' | 'success' | 'error';
    message: string | null;
};

export const IDLE_ACTION_STATE: ActionState = { status: 'idle', message: null };

export function actionSuccess(message: string): ActionState {
    return { status: 'success', message };
}

export function actionError(message: string): ActionState {
    return { status: 'error', message };
}

/** Session/permission failures use one message so they read consistently. */
export const ACTION_NOT_AUTHORIZED = '会话已失效或没有权限，请重新登录后再试。';
export const ACTION_NOT_FOUND = '目标内容不存在或已被删除。';

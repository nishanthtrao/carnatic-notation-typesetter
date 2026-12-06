/*
 * Where the Feedback box sends messages: a Google Form owned by the maintainer.
 * When the ids are filled in, also put back the desktop Help menu's
 *   { label: 'Feedback and Suggestions…', click: () => send('feedback') }
 * and the manual's Feedback section (commented out in docs/manual.html).
 * The ids come from the form's "Get pre-filled link" (…/d/e/<id>/viewform?…&entry.<n>=…).
 * SPDX-License-Identifier: GPL-2.0-only
 */
export const FEEDBACK_FORM = {
  id: '',
  entry: {
    kind: '',
    summary: '',
    details: '',
    notation: '',
    replyTo: '',
    device: '',
  },
};

/** Whether the form's ids are filled in. Until they are, the Feedback box is hidden everywhere. */
export const formReady = () => Boolean(FEEDBACK_FORM.id && FEEDBACK_FORM.entry.summary);

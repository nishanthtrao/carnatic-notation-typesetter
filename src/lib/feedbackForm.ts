/*
 * Where the Feedback box sends messages: a Google Form owned by the maintainer.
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

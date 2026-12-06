/*
 * Where the Feedback box sends messages: a Google Form owned by the maintainer.
 * The ids come from the form's "Get pre-filled link" (…/d/e/<id>/viewform?…&entry.<n>=…).
 * SPDX-License-Identifier: GPL-2.0-only
 */
export const FEEDBACK_FORM = {
  id: '1FAIpQLSe1Jqs1IUgRCicLntZYvFIcEReddqU9OeGfmQPIngCQK6d0qQ',
  entry: {
    kind: '677156613',
    summary: '907230583',
    details: '505429899',
    notation: '110499949',
    replyTo: '291793583',
    device: '1600670396',
  },
};

/** Whether the form's ids are filled in. Until they are, the Feedback box is hidden everywhere. */
export const formReady = () => Boolean(FEEDBACK_FORM.id && FEEDBACK_FORM.entry.summary);

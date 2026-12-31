export const EXAMPLE_TEXT = `Weekend in Cappadocia

We leave on Friday at 18:00 and drive through the evening. The balloon ride starts at 05:30, so we go to bed early.

Bring: warm jacket, water, camera.

Dinner is at the small place near the castle. We need a table for four.

Money: everyone pays for their own balloon ride.`;

/** Each edit: find `after`, remove what follows it if given, then write `add` there. */
export const exampleEdits: Record<'Ada' | 'Ben', { after: string; remove?: string; add?: string }[]> = {
  Ada: [
    { after: 'leave on ', remove: 'Friday', add: 'Thursday' },
    { after: 'water, camera', add: ', headlamp' },
    { after: 'at the small ', add: 'family ' },
  ],
  Ben: [
    { after: 'leave on ', remove: 'Friday', add: 'Saturday' },
    { after: 'Bring: ', add: 'cash, ' },
    { after: 'water, camera.\n\n', remove: 'Dinner is at the small place near the castle. ' },
    { after: 'own balloon ride.', add: ' We split the petrol.' },
  ],
};

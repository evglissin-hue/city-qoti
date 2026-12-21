// The evening round's views, one export line per file. The builders live in the files
// their tracks own: view/places.ts, view/gaps.ts and view/evening.ts. Nobody edits this
// file in the wave but to add an export line.
export { eveningView, residentEvening, townEvenings } from './evening';
export { gapsView, gapView } from './gaps';
export { footfallView, placesView, placeView, roundStopViews, streetViews } from './places';

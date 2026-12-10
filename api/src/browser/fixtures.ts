export const FIXTURE_OWNER = 'assessment-phase-2';

export const fixturePeople = [
  { _id: 'mira', displayName: 'Mira' },
  { _id: 'jules', displayName: 'Jules' },
  { _id: 'ren', displayName: 'Ren' },
  { _id: 'ivo', displayName: 'Ivo' },
  { _id: 'sana', displayName: 'Sana' },
] as const;

export const fixtureSites = [
  {
    address: 'harbor.zz',
    authorId: 'mira',
    html: `<!doctype html><title>Morning at the Harbor</title>
      <h1>Morning at the Harbor</h1>
      <p>The harbor wakes under a thin band of light. Gulls turn above the pilings while the tide charts dry in the window of the old signal house.</p>
      <p>Every rope has its own sound against the dock. The keepers mark the water, trade notes, and carry the first basket of the morning toward the market.</p>
      <p>At the edge of town, a path follows the seawall to a place where the stones hold little pools of clear water.</p>
      <p>Start with the <a href="tidepool.zz">low-water notebook</a>, or follow the road inland to <a href="market.zz">the market</a>.</p>`,
  },
  {
    address: 'tidepool.zz',
    authorId: 'mira',
    html: `<!doctype html><title>The Low Water Notebook</title>
      <h1>The Low Water Notebook</h1>
      <p>At low tide, small worlds appear between the stones. A patient observer can spend an hour beside one pool and still miss its quiet changes.</p>
      <p>Green anemones draw in their crowns as a shadow passes. A hermit crab tests the boundary of its borrowed shell, then disappears beneath a ledge flecked with salt.</p>
      <p>On clear mornings, bioluminescence is only a word in the notebook; at night, a soft blue trace follows each disturbed ripple. The water keeps its own record.</p>
      <p>Beyond the breakwater, a forest of kelp bends with the current. Farther down the pier, lanterns guide the late ferry home.</p>
      <p>Read the <a href="kelp.zz">field notes on kelp</a>, or continue to the <a href="lantern.zz">pier lights</a>.</p>`,
  },
  {
    address: 'kelp.zz',
    authorId: 'jules',
    html: `<!doctype html><title>A Forest Below</title>
      <h1>A Forest Below</h1>
      <p>Below the surface, kelp streams north and south with the current. Its long blades make shelter for small fish and cast moving shadows over the pale sand.</p>
      <p>After sunset the water can hold a faint bioluminescence. It gathers around a passing oar, then fades before the boat reaches the outer marker.</p>
      <p>The forest changes with the season. A warm current loosens old fronds; a winter storm folds the canopy close to the rocks. Each visit finds a different arrangement.</p>
      <p>Continue to <a href="weather.zz">the wind station</a>, or follow a charted path toward <a href="reef.zz">the reef census</a>.</p>`,
  },
  {
    address: 'weather.zz',
    authorId: 'jules',
    html: `<!doctype html><title>Reading the Wind</title>
      <h1>Reading the Wind</h1>
      <p>The west wind carries the smell of rain. Cloud bands flatten above the channel, and the barometer falls by a small but steady measure.</p>
      <p>At the weather station, observations are written before they are interpreted. A gull may turn inland; a buoy may ring twice against a rising swell.</p>
      <p>Some evenings the harbor lights blur in the mist. The safest course is not always the shortest one, and old notes can help a crew decide when to wait.</p>
      <p>For now, the distant address <a href="storm-signal.zz">storm signal</a> has no station, but the channel remains open.</p>`,
  },
] as const;

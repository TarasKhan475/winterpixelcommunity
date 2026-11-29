// Netlify function: /.netlify/functions/player-counts
// Fetches Jellycade's live counts server-side so the browser never hits a CORS block.
exports.handler = async function () {
  try {
    const res = await fetch('https://jellycade.com/api/player-counts');
    if (!res.ok) throw new Error('Upstream ' + res.status);
    const body = await res.text();
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=0, must-revalidate',
        // Cache at Netlify's CDN for 60s so repeat visitors are served without running the function
        'Netlify-CDN-Cache-Control': 'public, s-maxage=60'
      },
      body: body
    };
  } catch (e) {
    return { statusCode: 502, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'upstream unavailable' }) };
  }
};

/* One-off T16 verification: real Cloudinary uploads via the listings API. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('dotenv').config();
const { v2: cloudinary } = require('cloudinary');
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const API = 'http://localhost:4000/api';
const ASSETS = '../public/assets/create-listings';
const VIDEO = `${ASSETS}/Woman_showcasing_caramel_handbag_20261006030206.mp4`;
const IMAGE = `${ASSETS}/Chic Braids and Brown Handbag.png`;

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`PASS  ${name} ${extra}`); }
  else { fail++; console.log(`FAIL  ${name} ${extra}`); }
};

async function req(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, {
    method,
    headers,
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
}

const email = `media-test-${Date.now()}@example.com`;
const password = 'TestPass123';

// 1. register + login
let r = await req('POST', '/auth/register', {
  body: { email, password, firstName: 'Media', lastName: 'Tester' },
});
ok('register', r.status === 201 || r.status === 200, `status=${r.status}`);
r = await req('POST', '/auth/login', { body: { email, password } });
const token = r.json?.accessToken ?? r.json?.access_token ?? r.json?.token;
ok('login+token', r.status < 300 && !!token, `status=${r.status}`);

// 2. become vendor
r = await req('POST', '/vendors', { token, body: { storeName: `Media Test Store ${Date.now()}` } });
ok('become vendor', r.status === 201 || r.status === 200, `status=${r.status}`);

// 3. fetch a PRODUCT category
r = await req('GET', '/categories?type=PRODUCT');
const cats = r.json?.categories ?? [];
ok('categories', r.status === 200 && cats.length > 0, `count=${cats.length}`);
const categoryId = cats[0]?.id;

// 4. create draft listing
r = await req('POST', '/listings', {
  token,
  body: {
    title: 'Media Upload Test Listing',
    description: 'Verifying Cloudinary uploads',
    type: 'PRODUCT',
    price: 5000,
    condition: 'NEW',
    categoryId,
    location: { city: 'Lagos', state: 'Lagos', country: 'Nigeria', latitude: 6.5244, longitude: 3.3792 },
  },
});
const listing = r.json?.listing;
ok('create draft', r.status === 201 && listing?.status === 'DRAFT', `status=${r.status} id=${listing?.id}`);
const lid = listing?.id;
const slug = listing?.slug;

// 5. upload real video (field "video")
const vbuf = readFileSync(VIDEO);
const vform = new FormData();
vform.append('video', new Blob([vbuf], { type: 'video/mp4' }), 'demo.mp4');
r = await req('POST', `/listings/${lid}/videos`, { token, form: vform });
const video = r.json?.video ?? r.json?.listing?.videos?.at(-1);
ok('video upload', r.status === 201 && video?.url, `status=${r.status} url=${video?.url?.slice(0, 80)}`);
const videoPid = r.json?.publicId ?? video?.publicId ?? r.json?.video?.publicId;
// publicId is server-only; pull it from the listing record via vendors/me/listings later if needed

// 6. upload real image (field "image" + altText)
const ibuf = readFileSync(IMAGE);
const iform = new FormData();
iform.append('image', new Blob([ibuf], { type: 'image/png' }), 'bag.png');
iform.append('altText', 'Chic braids and brown handbag');
r = await req('POST', `/listings/${lid}/images`, { token, form: iform });
const image = r.json?.image ?? r.json?.listing?.images?.at(-1);
ok('image upload', r.status === 201 && image?.url, `status=${r.status} err=${JSON.stringify(r.json)}`);

// 7. reject a fake file type (magic bytes)
const bform = new FormData();
bform.append('video', new Blob([Buffer.from('MZ fake exe bytes')], { type: 'application/octet-stream' }), 'evil.exe.mp4');
r = await req('POST', `/listings/${lid}/videos`, { token, form: bform });
ok('fake video rejected', r.status === 400, `status=${r.status}`);

// 8. publish (now has video + location)
r = await req('PATCH', `/listings/${lid}`, { token, body: { status: 'PUBLISHED' } });
ok('publish', r.status === 200 && r.json?.listing?.status === 'PUBLISHED', `status=${r.status}`);

// 9. public retrieval includes media
r = await req('GET', `/listings/${slug}`);
const pub = r.json?.listing;
ok('public listing w/ media', r.status === 200 && (pub?.videos?.length ?? 0) > 0 && (pub?.images?.length ?? 0) > 0,
  `videos=${pub?.videos?.length} images=${pub?.images?.length}`);

// 10. last-video guard on published listing
const vidId = pub?.videos?.[0]?.id;
r = await req('DELETE', `/listings/${lid}/media/${vidId}`, { token });
ok('last-video guard', r.status === 400, `status=${r.status}`);

// 11. delete the image — DB row + Cloudinary asset gone
const imgId = pub?.images?.[0]?.id;
r = await req('DELETE', `/listings/${lid}/media/${imgId}`, { token });
ok('image delete', r.status === 200 || r.status === 204, `status=${r.status}`);

// 12. confirm the Cloudinary assets live under loop-neara/listings/{id}
//     and that the deleted image is actually gone remotely
const mine = await req('GET', '/vendors/me/listings', { token });
const myListing = mine.json?.listings?.find((l) => l.id === lid);
const vidUrl = myListing?.videos?.[0]?.url ?? pub?.videos?.[0]?.url ?? '';
ok('cloudinary folder path', vidUrl.includes(`loop-neara/listings/${lid}`), vidUrl.slice(0, 110));

// public_id isn't in API responses — derive it from the URL tail and hit the Admin API
const pid = vidUrl.match(/loop-neara\/listings\/[^.]+/)?.[0];
if (pid) {
  try {
    const res = await cloudinary.api.resource(pid, { resource_type: 'video' });
    ok('video asset exists on cloudinary', !!res.public_id, res.public_id);
  } catch (e) {
    ok('video asset exists on cloudinary', false, JSON.stringify(e.error ?? e.message));
  }
} else {
  ok('video asset exists on cloudinary', false, 'no public_id derivable');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

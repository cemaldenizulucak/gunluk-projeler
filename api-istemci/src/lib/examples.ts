import { emptyRow, type RequestDraft } from './types';
import { paramsFromUrl } from './url';

export interface Example {
  name: string;
  note: string;
  draft: RequestDraft;
}

const make = (d: Partial<RequestDraft> & Pick<RequestDraft, 'url'>): RequestDraft => ({
  method: 'GET',
  params: paramsFromUrl(d.url),
  headers: [emptyRow()],
  bodyType: 'none',
  body: '',
  ...d,
});

/** Free, key-less public APIs that allow browser (CORS) requests. */
export const EXAMPLES: Example[] = [
  {
    name: 'List todos',
    note: 'Uses the {{baseUrl}} variable',
    draft: make({
      url: '{{baseUrl}}/todos?_limit=5&completed=false',
      headers: [{ key: 'Accept', value: 'application/json', enabled: true }],
    }),
  },
  {
    name: 'Create a post',
    note: 'POST with a JSON body',
    draft: make({
      method: 'POST',
      url: '{{baseUrl}}/posts',
      bodyType: 'json',
      body: JSON.stringify({ title: 'Hello from Pingbox', body: 'Sent from the browser', userId: 1 }, null, 2),
    }),
  },
  {
    name: 'Search products',
    note: 'Query params on a real catalogue',
    draft: make({ url: 'https://dummyjson.com/products/search?q=phone&limit=3&select=title,price,rating' }),
  },
  {
    name: 'Echo my headers',
    note: 'The server sends back what it received',
    draft: make({ url: 'https://httpbin.org/headers', headers: [{ key: 'X-Trace-Id', value: 'pingbox-demo-42', enabled: true }] }),
  },
  {
    name: 'A 404 response',
    note: 'How an error status looks',
    draft: make({ url: 'https://httpbin.org/status/404' }),
  },
];

export const DEFAULT_VARIABLES = [{ key: 'baseUrl', value: 'https://jsonplaceholder.typicode.com' }];

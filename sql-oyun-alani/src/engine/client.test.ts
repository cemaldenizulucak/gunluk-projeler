import { WorkerClient, type Reply, type Request } from './client';
import { CancelledError } from './types';

class FakeWorker {
  onmessage: Worker['onmessage'] = null;
  onerror: Worker['onerror'] = null;
  sent: Request[] = [];
  terminated = false;
  postMessage(request: Request) {
    this.sent.push(request);
  }
  terminate() {
    this.terminated = true;
  }
  reply(reply: Reply) {
    this.onmessage?.call(this as unknown as Worker, { data: reply } as MessageEvent<Reply>);
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const client = new WorkerClient(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker as unknown as Worker;
  });
  return { client, workers };
}

it('matches replies to calls by id, in any order', async () => {
  const { client, workers } = setup();
  const first = client.exportFile();
  const second = client.explain({ sql: 'x', from: 0 });
  const [a, b] = workers[0]!.sent;
  workers[0]!.reply({ id: b!.id, ok: true, value: 'plan' });
  workers[0]!.reply({ id: a!.id, ok: false, message: 'busy' });
  await expect(second).resolves.toBe('plan');
  await expect(first).rejects.toThrow('busy');
});

it('cancel ends the worker, rejects the call and starts a new worker for the next one', async () => {
  const { client, workers } = setup();
  const endless = client.run([]);
  client.cancel();
  await expect(endless).rejects.toBeInstanceOf(CancelledError);
  expect(workers[0]!.terminated).toBe(true);
  void client.run([]);
  expect(workers).toHaveLength(2);
});

it('a worker that cannot load rejects instead of hanging', async () => {
  const { client, workers } = setup();
  const call = client.exportFile();
  workers[0]!.onerror?.call(workers[0] as unknown as Worker, { message: '' } as ErrorEvent);
  await expect(call).rejects.toThrow('could not be loaded');
});

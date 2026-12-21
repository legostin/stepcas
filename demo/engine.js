// Await a ready worker before starting the calculation clock. A failed module load
// gets one fresh worker, with the original requests still queued.
const makeWorker = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

export function engineClient({ create = makeWorker, startupMs = 15000, taskMs = 8000 } = {}) {
    let worker;
    let ready = false;
    let startup;
    let nextId = 1;
    const pending = new Map();

    function stop() {
        clearTimeout(startup);
        worker?.terminate();
        worker = null;
        ready = false;
    }

    function finish(id, response) {
        const request = pending.get(id);
        if (!request) return;
        pending.delete(id);
        clearTimeout(request.timer);
        request.resolve(response);
    }

    function fail(response) {
        stop();
        for (const id of pending.keys()) finish(id, response);
    }

    function send(id, request) {
        request.timer = setTimeout(() => fail({ timeout: true }), taskMs);
        try {
            worker.postMessage({ ...request.message, id });
        } catch {
            finish(id, { unavailable: true });
        }
    }

    function start(retry) {
        let current;
        function loadFailed() {
            if (worker !== current) return;
            if (retry && !ready) {
                stop();
                start(false);
            } else fail({ unavailable: true });
        }
        try {
            current = create();
        } catch {
            if (retry) start(false);
            else fail({ unavailable: true });
            return;
        }
        worker = current;
        startup = setTimeout(loadFailed, startupMs);
        worker.onerror = loadFailed;
        worker.onmessage = ({ data }) => {
            if (worker !== current) return;
            if (data.ready) {
                if (ready) return;
                ready = true;
                clearTimeout(startup);
                for (const [id, request] of pending) send(id, request);
            } else if (ready) finish(data.id, data);
        };
    }

    return (message) =>
        new Promise((resolve) => {
            const id = nextId++;
            const request = { message, resolve };
            pending.set(id, request);
            if (ready) send(id, request);
            else if (!worker) start(true);
        });
}

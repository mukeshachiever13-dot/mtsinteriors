/**
 * MTS Interior Designer — Backend-Ready API Adapter
 *
 * When `MTS_CONFIG.apiBaseUrl` is null, methods run locally using
 * localStorage (with an in-memory fallback if storage is blocked) and
 * clearly labeled sample data for the client dashboard.
 *
 * Set `MTS_CONFIG.apiBaseUrl` in js/config.js to connect a real backend.
 */
(function (global) {
  'use strict';

  var memStore = {};
  var STORAGE_PREFIX = 'mts_';

  function store(key, value) {
    var fullKey = STORAGE_PREFIX + key;
    try {
      if (value === undefined) {
        var raw = global.localStorage.getItem(fullKey);
        return raw ? JSON.parse(raw) : null;
      }
      if (value === null) {
        global.localStorage.removeItem(fullKey);
      } else {
        global.localStorage.setItem(fullKey, JSON.stringify(value));
      }
    } catch (err) {
      if (value === undefined) return memStore[fullKey] || null;
      if (value === null) delete memStore[fullKey];
      else memStore[fullKey] = value;
    }
    return null;
  }

  function hashPassword(text) {
    if (global.crypto && global.crypto.subtle && global.TextEncoder) {
      return global.crypto.subtle
        .digest('SHA-256', new global.TextEncoder().encode(text))
        .then(function (buf) {
          return Array.prototype.map
            .call(new Uint8Array(buf), function (b) {
              return ('0' + b.toString(16)).slice(-2);
            })
            .join('');
        });
    }
    return Promise.resolve(btoa(unescape(encodeURIComponent(text))));
  }

  function getSampleDashboard() {
    var approvedIds = store('approved_finishes') || [];
    var finishes = [
      { id: 'f1', name: 'Kitchen shutter finish', detail: 'Orchid high-gloss acrylic', color: '#a10f78', status: 'Needs approval' },
      { id: 'f2', name: 'Pooja unit doors', detail: 'Ivory gloss, brass bell cut-outs', color: '#efe4d4', status: 'Needs approval' },
      { id: 'f3', name: 'Living wall panel', detail: 'Teak veneer, 8 mm groove', color: '#a8531c', status: 'Needs approval' },
      { id: 'f4', name: 'Master wardrobe', detail: 'Walnut laminate, 1 mm', color: '#6b3a1a', status: 'Approved' },
      { id: 'f5', name: 'Kitchen countertop', detail: 'Black marble, 20 mm', color: '#2c2622', status: 'Approved' }
    ].map(function (item) {
      if (approvedIds.indexOf(item.id) > -1) {
        return Object.assign({}, item, { status: 'Approved' });
      }
      return item;
    });

    return {
      isSample: true,
      stages: ['Visit', 'Plan', 'Quote', 'Site', 'Wood', 'Handover'],
      areas: [
        { name: 'Kitchen', plan: 5.2, spent: 4.6 },
        { name: 'Pooja', plan: 2.6, spent: 2.1 },
        { name: 'Living', plan: 4.1, spent: 2.9 },
        { name: 'Master', plan: 3.6, spent: 1.8 },
        { name: 'Ceiling', plan: 2.2, spent: 2.0 },
        { name: 'Bath', plan: 1.8, spent: 0.4 }
      ],
      projects: [
        {
          id: 'p1',
          name: '3 BHK modular & woodwork, 1,450 sq ft',
          img: 'img/m7.jpg',
          stageIndex: 4,
          progressPct: 68,
          status: 'On track',
          tone: 'good',
          budgetUnits: 19.3,
          spentUnits: 12.6
        },
        {
          id: 'p2',
          name: 'Pooja unit and foyer shelving',
          img: 'img/m10.jpg',
          stageIndex: 2,
          progressPct: 32,
          status: 'Finish review',
          tone: 'warn',
          budgetUnits: 4.8,
          spentUnits: 1.2
        },
        {
          id: 'p3',
          name: 'Teak jali & carved settee order',
          img: 'img/m4.jpg',
          stageIndex: 1,
          progressPct: 18,
          status: '3D in review',
          tone: 'acc',
          budgetUnits: 3.4,
          spentUnits: 0.4
        }
      ],
      finishes: finishes,
      visits: [
        { date: 'Mon 14 Dec', purpose: 'Woodwork measurement check', project: '3 BHK modular & woodwork', status: 'Confirmed' },
        { date: 'Thu 17 Dec', purpose: 'Ceiling light & cove positions', project: '3 BHK modular & woodwork', status: 'Confirmed' },
        { date: 'Tue 22 Dec', purpose: 'Pooja unit wall measure', project: 'Pooja unit and foyer shelving', status: 'Requested' },
        { date: 'Sat 26 Dec', purpose: 'Kitchen shutter fitting check', project: '3 BHK modular & woodwork', status: 'Planned' }
      ],
      nextUp: [
        { title: 'Ceiling light positions', when: 'Thu 17 Dec', tone: 'acc', label: 'Planned' },
        { title: 'Pooja unit wall measure', when: 'Tue 22 Dec', tone: 'warn', label: 'Action' },
        { title: 'Kitchen shutter fitting check', when: 'Sat 26 Dec', tone: 'good', label: 'Planned' }
      ]
    };
  }

  function request(path, options) {
    var cfg = global.MTS_CONFIG;
    var sess = store('session');
    var headers = Object.assign(
      { 'Content-Type': 'application/json' },
      sess && sess.token ? { Authorization: 'Bearer ' + sess.token } : {},
      (options && options.headers) || {}
    );

    return global.fetch(cfg.apiBaseUrl + path, Object.assign({}, options, {
      headers: headers,
      credentials: 'include'
    })).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.message || 'Request failed');
          err.status = res.status;
          err.field = data.field || null;
          throw err;
        }
        return data;
      });
    });
  }

  global.MTSApi = {
    isLiveBackend: function () {
      return Boolean(global.MTS_CONFIG && global.MTS_CONFIG.apiBaseUrl);
    },

    getSession: function () {
      return store('session');
    },

    register: function (name, email, password) {
      var cfg = global.MTS_CONFIG;
      if (this.isLiveBackend()) {
        return request(cfg.endpoints.register, {
          method: 'POST',
          body: JSON.stringify({ name: name, email: email, password: password })
        }).then(function (data) {
          var sess = { name: data.user.name, email: data.user.email, token: data.token || null, isSample: false };
          store('session', sess);
          return sess;
        });
      }

      var users = store('users') || [];
      if (users.some(function (u) { return u.email === email; })) {
        var dupErr = new Error('This email is already registered. Log in instead.');
        dupErr.field = 'email';
        return Promise.reject(dupErr);
      }

      return hashPassword(password).then(function (hash) {
        users.push({ name: name, email: email, pw: hash });
        store('users', users);
        var sess = { name: name, email: email, isSample: true };
        store('session', sess);
        return sess;
      });
    },

    login: function (email, password) {
      var cfg = global.MTS_CONFIG;
      if (this.isLiveBackend()) {
        return request(cfg.endpoints.login, {
          method: 'POST',
          body: JSON.stringify({ email: email, password: password })
        }).then(function (data) {
          var sess = { name: data.user.name, email: data.user.email, token: data.token || null, isSample: false };
          store('session', sess);
          return sess;
        });
      }

      var users = store('users') || [];
      var user = users.filter(function (u) { return u.email === email; })[0];
      if (!user) {
        var missingErr = new Error('No account found for this email. Register first or open the sample dashboard.');
        missingErr.field = 'email';
        return Promise.reject(missingErr);
      }

      return hashPassword(password).then(function (hash) {
        if (hash !== user.pw) {
          var pwErr = new Error('Password is incorrect.');
          pwErr.field = 'password';
          throw pwErr;
        }
        var sess = { name: user.name, email: user.email, isSample: true };
        store('session', sess);
        return sess;
      });
    },

    loginSample: function () {
      var sess = { name: 'Sample Client', email: 'sample@mtsinteriorwork.com', isSample: true };
      store('session', sess);
      return Promise.resolve(sess);
    },

    logout: function () {
      var cfg = global.MTS_CONFIG;
      if (this.isLiveBackend()) {
        return request(cfg.endpoints.logout, { method: 'POST' })
          .catch(function () {})
          .then(function () { store('session', null); });
      }
      store('session', null);
      return Promise.resolve();
    },

    submitEnquiry: function (payload) {
      var cfg = global.MTS_CONFIG;
      if (this.isLiveBackend()) {
        return request(cfg.endpoints.enquiries, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }

      var saved = store('enquiries') || [];
      var record = Object.assign({}, payload, { id: 'enq_' + Date.now(), createdAt: new Date().toISOString() });
      saved.push(record);
      store('enquiries', saved);
      return Promise.resolve({ ok: true, mode: 'local', enquiry: record });
    },

    getDashboardData: function () {
      var cfg = global.MTS_CONFIG;
      if (this.isLiveBackend()) {
        return request(cfg.endpoints.dashboard, { method: 'GET' });
      }
      return Promise.resolve(getSampleDashboard());
    },

    approveFinish: function (finishId) {
      var cfg = global.MTS_CONFIG;
      if (this.isLiveBackend()) {
        return request(cfg.endpoints.approveFinish + '/' + encodeURIComponent(finishId) + '/approve', {
          method: 'POST'
        });
      }

      var approvedIds = store('approved_finishes') || [];
      if (approvedIds.indexOf(finishId) === -1) {
        approvedIds.push(finishId);
        store('approved_finishes', approvedIds);
      }
      return Promise.resolve({ ok: true, finishId: finishId, status: 'Approved' });
    }
  };
})(window);

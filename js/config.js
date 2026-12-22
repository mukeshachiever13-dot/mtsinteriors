/**
 * MTS Interior Designer — Site & Backend Configuration
 *
 * 1. Contact details: fill in your phone, email and studio address below.
 *    Leave empty until ready; configured values render automatically on
 *    the Enquire section and footer.
 * 2. Backend integration: set `apiBaseUrl` (for example
 *    'https://api.mtsinteriorwork.com/v1') to route auth, enquiries and
 *    dashboard calls to your live server instead of local browser storage.
 */
window.MTS_CONFIG = {
  brand: 'MTS Interior Designer',
  domain: 'mtsinteriorwork.com',

  contact: {
    phone: '+91 98404 84920',
    whatsapp: '+91 73051 11646',
    email: '',   // e.g. 'hello@mtsinteriorwork.com'
    address: ''  // e.g. 'Workshop & Studio, City, State'
  },

  apiBaseUrl: null,

  endpoints: {
    login: '/auth/login',
    register: '/auth/register',
    logout: '/auth/logout',
    enquiries: '/enquiries',
    dashboard: '/dashboard',
    approveFinish: '/finishes' // POST /finishes/:id/approve
  }
};

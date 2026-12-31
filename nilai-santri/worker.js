// Worker Sites untuk Nilai Santri.
// Aplikasi sepenuhnya statis; semua data demo tersimpan di localStorage browser.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};

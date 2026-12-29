// lilacatering.nl houdt zijn nameservers bij Strato (vanwege de mail).
// Workers accepteren dan geen eigen domein, Pages wel: www is een CNAME naar
// het pages.dev-adres en dit stuurt elk verzoek door naar de echte Worker.
export default {
  fetch(request, env) {
    return env.SITE.fetch(request);
  },
};

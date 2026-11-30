export function HeroBanner() {
  return (
    <section id="top" className="bg-white">
      <div className="mx-auto max-w-7xl px-4 pt-4 pb-2 sm:px-6 sm:pt-5 lg:px-8">
        <div className="relative h-[170px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-[240px] lg:h-[300px]">
          <img
            src="/src/assets/images/hero_smart_buy_banner_1795981081531.jpg"
            alt="Smart Buy Store curated USA deals showcase"
            className="h-full w-full object-cover object-center"
            referrerPolicy="no-referrer"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 lg:p-8">
            <h1 className="font-display max-w-2xl text-lg font-bold tracking-tight text-white sm:text-2xl lg:text-3xl [text-wrap:balance]">
              Curated USA Deals at Verified Retailer Prices
            </h1>
          </div>
        </div>
      </div>
    </section>
  );
}

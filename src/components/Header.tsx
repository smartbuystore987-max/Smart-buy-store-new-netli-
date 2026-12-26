interface HeaderProps {
  onGoHome: () => void;
}

export function Header({ onGoHome }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onGoHome();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          Smart Buy Store
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <a
            href="#latest-deals"
            onClick={(e) => {
              e.preventDefault();
              onGoHome();
              window.setTimeout(() => {
                document.getElementById('latest-deals')?.scrollIntoView({ behavior: 'smooth' });
              }, 30);
            }}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            All Deals
          </a>
          <a
            href="#latest-deals"
            onClick={(e) => {
              e.preventDefault();
              onGoHome();
              window.setTimeout(() => {
                document.getElementById('latest-deals')?.scrollIntoView({ behavior: 'smooth' });
              }, 30);
            }}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Categories
          </a>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <a
            href="#latest-deals"
            onClick={(e) => {
              e.preventDefault();
              onGoHome();
              window.setTimeout(() => {
                document.getElementById('latest-deals')?.scrollIntoView({ behavior: 'smooth' });
              }, 30);
            }}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
          >
            Browse Deals
          </a>
        </div>
      </div>
    </header>
  );
}

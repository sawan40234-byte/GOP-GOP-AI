import { BrandMark } from './BrandMark';

export function SplashScreen({ statusText = 'Preparing your workspace...' }: { statusText?: string }) {
  return (
    <div className="min-h-screen bg-[#070B19] text-slate-100 flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center space-y-5">
        <BrandMark variant="full" size="xl" showTagline />
        <div className="flex items-center gap-2 pt-2" aria-label={statusText}>
          <span className="w-2 h-2 rounded-full bg-blue-400 typing-dot" />
          <span className="w-2 h-2 rounded-full bg-indigo-400 typing-dot" />
          <span className="w-2 h-2 rounded-full bg-purple-400 typing-dot" />
        </div>
        <p className="text-xs text-slate-400">{statusText}</p>
      </div>
    </div>
  );
}

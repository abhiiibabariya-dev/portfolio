import FadeIn from '../components/FadeIn';
import { Activity, Github, ShieldAlert, Terminal, Database } from 'lucide-react';

const REPOS = [
  { name: 'portfolio', description: 'Cybersecurity portfolio with interview scheduling, SMC, and case studies', url: 'https://github.com/abhiiibabariya-dev/portfolio', stars: 0, forks: 0, updated: '2026-12-15' },
  { name: 'CyberNest', description: 'Behavioral threat detection system with YARA, Sigma, and PowerShell obfuscation detections', url: 'https://github.com/abhiiibabariya-dev/CyberNest', stars: 0, forks: 0, updated: '2026-11-20' },
  { name: 'soc-automation-toolkit', description: 'SOC automation utilities with Wazuh, TheHive, Cortex, and Shuffle SOAR playbooks', url: 'https://github.com/abhiiibabariya-dev/soc-automation-toolkit', stars: 0, forks: 0, updated: '2026-11-10' },
  { name: 'threat-intelligence-blueteam', description: 'Blue-team threat intelligence and detection content with IOC enrichment', url: 'https://github.com/abhiiibabariya-dev/threat-intelligence-blueteam', stars: 0, forks: 0, updated: '2026-10-25' },
  { name: 'phishing-analyzer', description: 'Phishing investigation automation with email header analysis and URL pivoting', url: 'https://github.com/abhiiibabariya-dev/phishing-analyzer', stars: 0, forks: 0, updated: '2026-10-05' },
  { name: 'ioc-scanner', description: 'IOC extraction and enrichment across VirusTotal, AbuseIPDB, and Shodan', url: 'https://github.com/abhiiibabariya-dev/ioc-scanner', stars: 0, forks: 0, updated: '2026-09-28' },
  { name: 'sigma-rule-converter', description: 'Detection engineering utility for Sigma rule conversion and deployment', url: 'https://github.com/abhiiibabariya-dev/sigma-rule-converter', stars: 0, forks: 0, updated: '2026-09-15' },
  { name: 'crowdstrike-poc', description: 'CrowdStrike Falcon EDR proof-of-concept detections and hunting queries', url: 'https://github.com/abhiiibabariya-dev/crowdstrike-poc', stars: 0, forks: 0, updated: '2026-08-30' },
  { name: 'cyberjobs-dashboard', description: 'Cybersecurity job tracking dashboard with application pipeline management', url: 'https://github.com/abhiiibabariya-dev/cyberjobs-dashboard', stars: 0, forks: 0, updated: '2026-08-10' },
  { name: 'SMC-Computer-Supervisor-Exam-Prep', description: 'SMC Computer Supervisor exam preparation site hosted on GitHub Pages', url: 'https://github.com/abhiiibabariya-dev/SMC-Computer-Supervisor-Exam-Prep', stars: 0, forks: 0, updated: '2026-12-15' },
];

const THREAT_FEED = [
  { id: 'EVT-9001', time: '10:58:12', sev: 'CRITICAL', tech: 'T1566.001', source: 'CrowdStrike Falcon', desc: 'Spearphishing attachment detected on WKST-210', status: 'CONTAINED', color: '#ef4444' },
  { id: 'EVT-9000', time: '10:56:44', sev: 'HIGH', tech: 'T1059.001', source: 'Sysmon Event 1', desc: 'Encoded PowerShell spawned from WINWORD.EXE', status: 'BLOCKED', color: '#f97316' },
  { id: 'EVT-8999', time: '10:55:21', sev: 'HIGH', tech: 'T1110.001', source: 'Windows Security EVTX', desc: 'Brute-force login attempts from IP 45.61.184.22', status: 'IP_BLOCKED', color: '#f97316' },
  { id: 'EVT-8998', time: '10:53:03', sev: 'MEDIUM', tech: 'T1003.001', source: 'MDE Advanced Hunting', desc: 'LSASS memory handle requested by unsigned binary', status: 'BLOCKED', color: '#eab308' },
  { id: 'EVT-8997', time: '10:51:47', sev: 'MEDIUM', tech: 'T1071.001', source: 'Azure Log Analytics', desc: 'C2 beaconing pattern detected on outbound TLS', status: 'EDGE_DROP', color: '#eab308' },
  { id: 'EVT-8996', time: '10:50:11', sev: 'LOW', tech: 'T1047', source: 'Wazuh Rule 100003', desc: 'WMI remote execution query initiated', status: 'VERIFIED_OK', color: '#4ade80' },
];

export default function SecurityMonitoringConsole() {
  return (
    <section id="smc" className="px-4 sm:px-6 lg:px-8 py-20 md:py-28" style={{ backgroundColor: '#020203' }}>
      <FadeIn delay={0} y={40}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#ef4444]/10 border border-[#ef4444]/30 font-mono text-xs text-[#ef4444] mb-3">
              <ShieldAlert size={13} />
              <span>SMC // SECURITY MONITORING CONSOLE // LIVE</span>
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-bold uppercase leading-tight">Security<br />Operations<br />Overview</h2>
            <p className="mt-4 text-sm leading-relaxed text-[#8a8a96] max-w-xl">
              Live security posture across the portfolio infrastructure. Threat feed shows recent SOC events with MITRE ATT&CK technique mapping. GitHub monitor tracks open-source security tooling activity.
            </p>
          </div>
          <div className="flex gap-3 sm:gap-4 font-mono text-[10px]">
            <div className="flex items-center gap-2 px-3 py-2 border border-[#1e1e22] bg-[#0f0f10] rounded">
              <Activity size={12} className="text-[#4ade80]" />
              <span className="text-[#f0efea]">SYSTEM: ONLINE</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 border border-[#1e1e22] bg-[#0f0f10] rounded">
              <Database size={12} className="text-[#c8a96b]" />
              <span className="text-[#f0efea]">SUPABASE: CONNECTED</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 border border-[#1e1e22] bg-[#0f0f10] rounded">
              <Github size={12} className="text-[#f0efea]" />
              <span className="text-[#f0efea]">GITHUB: SYNCED</span>
            </div>
          </div>
        </div>
      </FadeIn>

      {/* Threat Feed Row */}
      <FadeIn delay={0.05} y={20}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-14">
          <div className="border border-[#1e1e22] bg-[#0a0a0b] p-6 rounded-xl">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Terminal size={14} className="text-[#f0efea]" />
                <span className="font-mono text-xs font-bold text-[#f0efea] tracking-widest">LIVE THREAT FEED</span>
              </div>
              <span className="font-mono text-[10px] text-[#4a4a54]">LAST 6 EVENTS</span>
            </div>
            <div className="space-y-3 font-mono text-xs">
              {THREAT_FEED.map((evt) => (
                <div key={evt.id} className="flex items-start gap-3 border-l-2 pl-3 py-2" style={{ borderLeftColor: evt.color }}>
                  <div className="flex flex-col gap-0.5">
                    <span className={evt.color === '#ef4444' ? 'text-[#ef4444] font-bold' : evt.color === '#f97316' ? 'text-[#f97316] font-bold' : evt.color === '#eab308' ? 'text-[#eab308] font-bold' : 'text-[#4ade80] font-bold'}>
                      {evt.sev}
                    </span>
                    <span className="text-[#4a4a54] text-[9px]">{evt.time} · {evt.tech}</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-[#8a8a96] leading-relaxed">{evt.desc}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[9px] px-1.5 py-0.5 rounded border font-bold" style={{ borderColor: evt.color + '40', color: evt.color }}>{evt.status}</span>
                      <span className="text-[9px] text-[#4a4a54]">{evt.source}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* GitHub Activity Row */}
          <div className="border border-[#1e1e22] bg-[#0a0a0b] p-6 rounded-xl lg:col-span-2">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Github size={14} className="text-[#f0efea]" />
                <span className="font-mono text-xs font-bold text-[#f0efea] tracking-widest">GITHUB // OPEN SOURCE SECURITY TOOLING</span>
              </div>
              <span className="font-mono text-[10px] text-[#4a4a54]">9 REPOSITORIES · DFIR · SOC · DETECTION</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {REPOS.map((repo) => (
                <div key={repo.name} className="border border-[#1e1e22] bg-[#0f0f10] p-4 rounded-lg group hover:border-[#c8a96b]/50 transition-colors">
                  <div className="flex justify-between items-start mb-2">
                    <a href={repo.url} target="_blank" rel="noreferrer" className="font-mono text-xs font-bold text-[#f0efea] group-hover:text-[#c8a96b]">{repo.name}</a>
                    <span className="font-mono text-[9px] text-[#4a4a54]">{repo.updated}</span>
                  </div>
                  <p className="font-mono text-[10px] text-[#8a8a96] leading-relaxed mb-3">{repo.description}</p>
                  <div className="flex items-center gap-4 font-mono text-[9px] text-[#4a4a54]">
                    <span>★ {repo.stars}</span>
                    <span>F {repo.forks}</span>
                    <a href={repo.url} target="_blank" rel="noreferrer" className="text-[#c8a96b] hover:text-[#f0efea]">VIEW →</a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </FadeIn>

      {/* SMC Summary Metrics */}
      <FadeIn delay={0.1} y={20}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'ACTIVE INVESTIGATIONS', value: '5', delta: '+2 vs last week' },
            { label: 'MITRE TECHNIQUES TRACKED', value: '24', delta: 'ATT&CK Framework' },
            { label: 'DAILY ALERTS TRIAGED', value: '100+', delta: 'CrowdStrike + Sysmon' },
            { label: 'MEAN TIME TO RESPOND', value: '< 30 min', delta: '80% reduction' },
          ].map((m) => (
            <div key={m.label} className="border border-[#1e1e22] bg-[#0f0f10] p-5 rounded-xl">
              <div className="font-mono text-[9px] text-[#4a4a54] tracking-widest mb-2">{m.label}</div>
              <div className="font-mono text-2xl font-bold text-[#f0efea]">{m.value}</div>
              <div className="mt-2 font-mono text-[9px] text-[#4ade80]">{m.delta}</div>
            </div>
          ))}
        </div>
      </FadeIn>
    </section>
  );
}

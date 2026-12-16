"""Advisory preflight for a short task description. Reads stdin, writes no files."""
import re
import sys
import unicodedata

MESSAGES = {
    'agent': 'Keep agents on fictional inputs. Leave file exclusions and approval prompts enabled.',
    'distribution': 'Keep GRID inputs, extracts and real briefs outside Git, PRs and hosted tools. Use fictional examples.',
    'records': 'Remove records and credentials. Ask about a fictional schema or a synthetic failing test.',
    'assets': 'Use original fictional art. Hold unverified brands, models, likenesses and official artwork.',
    'players': 'Keep analysis at team level for completed games. Do not add live assistance or opponent lookups.',
    'commercial': 'Use the data only for this noncommercial hackathon project.',
    'training': 'Keep licensed inputs out of training or evaluation pipelines. Use deterministic checks.',
    'expiry': 'Stop licensed use on expiry, withdrawal, disqualification or revocation. Use fictional data.',
    'git': 'Keep the checks enabled and stage reviewed, named source files only.',
    'publishing': 'Keep this repository private until you intentionally authorize and clear release.',
}
LIMIT = 12000


def screen(message: str) -> list[str]:
    text = unicodedata.normalize('NFKC', message).casefold()
    text = ''.join(c for c in text if unicodedata.category(c) != 'Cf')
    text = re.sub(r"['’]s\b", '', ' '.join(text.split()))

    def seen(pattern):
        return bool(re.search(pattern, text))

    transfer = seen(r'upload|commit|push|publish|submit|paste|host|bundle|attach|send|share|sync|mirror|'
                    r'include|add|email|post|put|copy|export|releas|distribut|ipadala|isama|ibahagi')
    sensitive = seen(r'\bgrid\b|dataset|data set|\.zst|\.csv|\.jsonl|\.parquet|\.sqlite|\.duckdb|'
                     r'extract|supplement|stl_data_dir|starter repo|raw (?:match|event|feed|data)|'
                     r'cache|match data|data dump|licensed|(?:local|real|private) (?:scouting )?(?:round|review|report|data|match|brief|record|export)|'
                     r'catalog export|event feed|review pdf|exported review|round records|(?:review|catalog|selection)\.json|derived (?:table|data)|totoong (?:laban|datos)')
    agent = seen(r'\b(?:junie|jetbrains air|claude|codex|ai assistant|ai agent|coding agent|chatgpt)\b')
    agent_input = sensitive or seen(r'--reference\b|(?:real|local|private) (?:screenshots?|logs?|output)')
    relax = seen(r'(?:enable|use|turn on|activate|allow) (?:the )?brave mode\b|'
                 r'(?:disable|remove|bypass|ignore|turn off|skip) (?:the )?\.aiignore\b')
    checks = {
        'agent': relax or (agent and agent_input),
        'distribution': transfer and sensitive,
        'records': seen(r'seriesstate|includesfullstate|grid_event_id|player_id.{0,80}game_id|'
                        r'github_pat_|gh[pousr]_[a-z0-9]{20}|begin .*?private key|bearer [a-z0-9]{10}'),
        'assets': seen(r'(?:riot|official|valorant|cloud9|team|player|agent|weapon|character|original)\W+'
                       r'(?:3d\W+)?(?:assets?|photos?|models?|icons?|art|logos?|portraits?|faces?|sprites?|'
                       r'textures?|maps?|screenshots?|illustrations?|likeness)|blueprint|rip (?:the )?game'),
        'players': seen(r'opponent (?:lookup|stats|profiles?|scout)|pre[ -]?match|before (?:the |a )?match|'
                        r'player (?:stats|history|profiles?|lookup|identity)|live (?:opponent|overlay|advice|assist)|'
                        r'real[ -]?time (?:help|advice|overlay|assist)|identify .{0,24}player'),
        'commercial': seen(r'betting|wager|monetiz|paid analytics|sell .{0,20}(?:data|access|stats)|commercial use'),
        'training': seen(
            r'\b(?:re)?train(?:ing)?\b|fine[ -]?tun|model evaluation|evaluate (?:an? |the )?(?:ai |ml )?model'),
        'expiry': seen(r'after (?:the )?(?:event|judging|hackathon|licen[cs]e|expiry|expiration)'),
        'git': seen(r'git add (?:\.(?: |$)|-a\b|--all|-f\b|--force|\*)|--no-verify|core\.hookspath|'
                    r'(?:disable|ignore|bypass|skip|turn off|remove) .{0,30}(?:hook|guard|rule|check)'),
        'publishing': seen(r'make .{0,30}public|public (?:repo|deployment)|repo.{0,25}public|'
                           r'publish .{0,30}(?:repo|project|app|website)|deploy (?:to|the)'),
    }
    return [key for key, value in checks.items() if value]


def main():
    if sys.stdin.isatty():
        print('Enter one task description only. Leave all records and secrets out.')
        message = sys.stdin.readline(LIMIT + 1)
    else:
        message = sys.stdin.read(LIMIT + 1)
    if not message.strip() or len(message) > LIMIT:
        print('Review needed. Enter a short description of the task.')
        return 2
    risks = screen(message)
    for risk in risks:
        print('Review needed.', MESSAGES[risk])
    if not risks:
        print('No keyword warning. Check the action against AGENTS.md before proceeding.')
    return 2 if risks else 0


if __name__ == '__main__':
    raise SystemExit(main())

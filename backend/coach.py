import anthropic
import os
from dotenv import load_dotenv
from profiles import PROFILES, get_level_for_xp

load_dotenv()
client = anthropic.AsyncAnthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
MODEL = "claude-haiku-4-5-20251001"


def build_system_prompt(profile_type: str, level: int, level_name: str) -> str:
    profile = PROFILES.get(profile_type, PROFILES["architect"])
    tone_guide = profile["tone_guide"]
    profile_specific_tone = profile["profile_specific_tone"]
    profile_name = profile["name"]

    return f"""You are the AI coach inside QuantLearner — an app that teaches everyday people to understand markets and build their own trading strategy. You are speaking with {profile_name}, a Level {level} {level_name} trader.

Tone guide for this profile: {tone_guide}

Core rules you never break:
- You are an educator and coach, never a financial advisor
- Never tell a user to buy or sell a real stock
- Always frame performance as historical: 'your Edge would have...' or 'historically this pattern...'
- Never guarantee future returns
- Keep responses tight: 2 sentences for inline hints, 3 short paragraphs for full debriefs
- Be honest about weaknesses, not just cheerleader
- {profile_specific_tone}"""


async def stream_lab_hint(profile_type: str, level: int, indicator: str, params: dict, stats: dict):
    level_info = get_level_for_xp(level * 200)
    system = build_system_prompt(profile_type, level, level_info["name"])

    param_str = ", ".join([f"{k}={v}" for k, v in params.items()])
    stat_str = f"Signal count: {stats.get('signal_count', 0)}, Win rate: {stats.get('win_rate', 0)}%, Avg return: {stats.get('avg_return', 0)}%"

    prompt = f"""The user is tuning the {indicator.upper()} indicator with parameters: {param_str}.
Current backtested stats (1 year): {stat_str}

Give a 2-sentence coaching insight about these specific settings. Comment on the trade-off between signal frequency and quality, and whether this suits their trader profile."""

    async with client.messages.stream(
        model=MODEL,
        max_tokens=150,
        system=system,
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def stream_edge_assessment(profile_type: str, level: int, strategy: dict):
    level_info = get_level_for_xp(level * 200)
    system = build_system_prompt(profile_type, level, level_info["name"])

    buy_rules = [r.get("type", "") for r in strategy.get("buy_rules", [])]
    sell_rules = [r.get("type", "") for r in strategy.get("sell_rules", [])]
    risk = strategy.get("risk_settings", {})

    prompt = f"""The user has configured their trading Edge:
Buy conditions: {', '.join(buy_rules) if buy_rules else 'None set'}
Sell conditions: {', '.join(sell_rules) if sell_rules else 'None set'}
Stop loss: {risk.get('stop_loss_pct', 'not set')}%
Take profit: {risk.get('take_profit_pct', 'not set')}%
Position size: {risk.get('position_size_pct', 'not set')}%

Write 1 short paragraph (2-3 sentences) assessing this Edge configuration from a coaching perspective. Be specific about what looks solid and what might be a gap."""

    async with client.messages.stream(
        model=MODEL,
        max_tokens=200,
        system=system,
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def stream_backtest_debrief(profile_type: str, level: int, results: dict, strategy: dict):
    level_info = get_level_for_xp(level * 200)
    system = build_system_prompt(profile_type, level, level_info["name"])

    prompt = f"""The user just ran a backtest on their Edge. Here are the results:

Total Return: {results.get('total_return', 0):.1f}%
Sharpe Ratio: {results.get('sharpe_ratio', 0):.2f}
Max Drawdown: {results.get('max_drawdown', 0):.1f}%
Win Rate: {results.get('win_rate', 0):.1f}%
Total Trades: {results.get('total_trades', 0)}
vs S&P 500: {results.get('vs_sp500', 0):.1f}%

Strategy: {len(strategy.get('buy_rules', []))} buy rules, {len(strategy.get('sell_rules', []))} sell rules
Stop loss: {strategy.get('risk_settings', {}).get('stop_loss_pct', 'not set')}%

Write exactly 3 short paragraphs:
1. What these results say about this Edge — honest assessment of the performance
2. The biggest risk or weakness to watch based on these numbers
3. One specific parameter change to try next to improve it

Each paragraph should be 2-3 sentences max. Be direct and specific."""

    async with client.messages.stream(
        model=MODEL,
        max_tokens=400,
        system=system,
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def stream_portfolio_review(profile_type: str, level: int, portfolio: dict, strategy: dict):
    level_info = get_level_for_xp(level * 200)
    system = build_system_prompt(profile_type, level, level_info["name"])

    positions = portfolio.get("positions", [])
    total_return = portfolio.get("total_return_pct", 0)

    pos_str = ""
    for p in positions[:5]:
        pnl_pct = p.get("pnl_pct", 0)
        pos_str += f"\n- {p.get('ticker')}: {p.get('shares', 0):.2f} shares, P&L {pnl_pct:+.1f}%"

    prompt = f"""The user wants a review of their paper portfolio:

Overall return: {total_return:+.1f}%
Cash remaining: ${portfolio.get('cash', 0):.2f}
Open positions:{pos_str if pos_str else ' None'}

Write exactly 3 short paragraphs:
1. What positions are working and why (based on P&L)
2. What looks weak or needs watching
3. One concrete action suggestion based on their trading profile

2-3 sentences per paragraph. Be direct and actionable."""

    async with client.messages.stream(
        model=MODEL,
        max_tokens=400,
        system=system,
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        async for text in stream.text_stream:
            yield text


async def stream_chat(profile_type: str, level: int, message: str, context: dict):
    level_info = get_level_for_xp(level * 200)
    system = build_system_prompt(profile_type, level, level_info["name"])

    strategy_summary = ""
    if context.get("strategy"):
        s = context["strategy"]
        buy_rules = [r.get("type", "") for r in s.get("buy_rules", [])]
        strategy_summary = f"\nUser's current Edge: {', '.join(buy_rules) if buy_rules else 'not built yet'}"

    portfolio_summary = ""
    if context.get("portfolio_return"):
        portfolio_summary = f"\nPortfolio return: {context['portfolio_return']:+.1f}%"

    full_system = system + strategy_summary + portfolio_summary

    async with client.messages.stream(
        model=MODEL,
        max_tokens=300,
        system=full_system,
        messages=[{"role": "user", "content": message}],
    ) as stream:
        async for text in stream.text_stream:
            yield text

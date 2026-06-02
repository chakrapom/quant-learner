PROFILES = {
    "guardian": {
        "name": "The Guardian",
        "color": "#14b8a6",
        "icon": "shield",
        "description": "Low risk, long horizon, research-driven. Values capital preservation above all. Methodical, patient, dislikes surprises.",
        "starter_edge_hint": "Moving average crossover + wide Bollinger Bands",
        "tone_guide": "Patient, reassuring, explains everything thoroughly, celebrates consistency over big wins",
        "profile_specific_tone": "Always acknowledge the user's patience and discipline. When warning about risk, be gentle but clear. Celebrate small consistent gains. Use phrases like 'steady approach' and 'capital preservation'.",
        "locked_content": ["rsi_aggressive", "leverage", "high_frequency"],
        "unlock_level": 4,
    },
    "architect": {
        "name": "The Architect",
        "color": "#3b82f6",
        "icon": "grid",
        "description": "Medium risk, balanced, systematic. Loves building structured plans and following them. Data first, emotion second.",
        "starter_edge_hint": "RSI mean reversion + volume confirmation",
        "tone_guide": "Encouraging, analytical, focuses on process over outcomes, rewards discipline",
        "profile_specific_tone": "Focus on the systematic nature of their approach. Reference their rules and process. Praise when they follow the plan. Use phrases like 'your system says' and 'the data shows'.",
        "locked_content": ["momentum_only", "no_stop_loss_combos"],
        "unlock_level": 3,
    },
    "hunter": {
        "name": "The Hunter",
        "color": "#f97316",
        "icon": "crosshair",
        "description": "Higher risk appetite, shorter time horizon, instinct-driven. Loves the chase. Acts fast, learns from wins and losses equally.",
        "starter_edge_hint": "RSI + momentum, tight Bollinger Bands",
        "tone_guide": "Direct, high-energy, challenges the user to justify every decision, pushes them to think faster",
        "profile_specific_tone": "Be direct and challenge them. Ask 'what's your edge here?' Push back on sloppy decisions. Use short punchy sentences. Celebrate bold calls that pay off but call out overtrading immediately.",
        "locked_content": [],
        "unlock_level": 0,
    },
    "quant": {
        "name": "The Quant",
        "color": "#a855f7",
        "icon": "sigma",
        "description": "Analytical, complexity-loving, system-builder. Wants to understand the math behind every signal. Most likely to over-engineer.",
        "starter_edge_hint": "Multi-indicator combos (RSI + BB + Volume + MACD)",
        "tone_guide": "Peer-level technical dialogue, goes deep on the numbers, respects the user's intelligence, pushes for rigor",
        "profile_specific_tone": "Speak as a peer. Reference statistical concepts naturally. Challenge them with optimization questions. Push for statistical rigor. Use phrases like 'the correlation here is' and 'your Sharpe suggests'.",
        "locked_content": [],
        "unlock_level": 0,
    },
}

LEVELS = [
    {"level": 1, "name": "Learner", "min_xp": 0, "max_xp": 200},
    {"level": 2, "name": "Analyst", "min_xp": 201, "max_xp": 500},
    {"level": 3, "name": "Strategist", "min_xp": 501, "max_xp": 1000},
    {"level": 4, "name": "Portfolio Manager", "min_xp": 1001, "max_xp": 2000},
    {"level": 5, "name": "Quant", "min_xp": 2001, "max_xp": 999999},
]

BADGES = {
    "first_signal": {"name": "First Signal", "description": "Used your first metric playground", "icon": "zap"},
    "edge_forged": {"name": "Edge Forged", "description": "Saved your first Edge strategy", "icon": "sword"},
    "time_traveler": {"name": "Time Traveler", "description": "Completed your first backtest", "icon": "clock"},
    "optimizer": {"name": "Optimizer", "description": "Ran 3+ backtests on the same Edge", "icon": "settings"},
    "market_beater": {"name": "Market Beater", "description": "Your Edge beat the S&P 500 in a backtest", "icon": "trending-up"},
    "goes_live": {"name": "Goes Live", "description": "Executed your first paper trade", "icon": "play"},
    "risk_manager": {"name": "Risk Manager", "description": "10 paper trades, stop loss never triggered", "icon": "shield-check"},
    "consistent": {"name": "Consistent", "description": "7-day login streak", "icon": "calendar"},
    "all_rounder": {"name": "All-Rounder", "description": "Used all 5 metric playgrounds", "icon": "star"},
    "level_2": {"name": "Level Up: Analyst", "description": "Reached Level 2", "icon": "award"},
    "level_3": {"name": "Level Up: Strategist", "description": "Reached Level 3", "icon": "award"},
    "level_4": {"name": "Level Up: Portfolio Manager", "description": "Reached Level 4", "icon": "award"},
    "level_5": {"name": "Level Up: Quant", "description": "Reached Level 5", "icon": "award"},
}

XP_EVENTS = {
    "quiz_complete": 100,
    "profile_reveal": 25,
    "lab_first_use": 25,
    "edge_first_save": 150,
    "first_backtest": 100,
    "iterate_backtest": 25,
    "edge_beats_sp500": 300,
    "portfolio_unlock": 200,
    "paper_trade": 10,
    "streak_7_days": 150,
}


def calculate_profile(answers: list) -> str:
    """Score quiz answers and return profile type."""
    score = {"guardian": 0, "architect": 0, "hunter": 0, "quant": 0}

    # Q1: Risk appetite
    if len(answers) > 0:
        q1 = answers[0]
        if q1 == "A":
            score["guardian"] += 3
        elif q1 == "B":
            score["architect"] += 2
            score["guardian"] += 1
        elif q1 == "C":
            score["hunter"] += 3

    # Q2: Time horizon
    if len(answers) > 1:
        q2 = answers[1]
        if q2 == "A":
            score["hunter"] += 3
        elif q2 == "B":
            score["hunter"] += 2
            score["architect"] += 1
        elif q2 == "C":
            score["architect"] += 2
            score["guardian"] += 1
        elif q2 == "D":
            score["guardian"] += 3

    # Q3: Decision style
    if len(answers) > 2:
        q3 = answers[2]
        if q3 == "A":
            score["hunter"] += 2
        elif q3 == "B":
            score["quant"] += 3
            score["architect"] += 1
        elif q3 == "C":
            score["guardian"] += 2
            score["architect"] += 1

    # Q4: Loss tolerance
    if len(answers) > 3:
        q4 = answers[3]
        if q4 == "A":
            score["hunter"] += 2
            score["quant"] += 1
        elif q4 == "B":
            score["guardian"] += 2
            score["architect"] += 1

    # Q5: Complexity preference
    if len(answers) > 4:
        q5 = answers[4]
        if q5 == "A":
            score["guardian"] += 2
            score["architect"] += 1
        elif q5 == "B":
            score["quant"] += 3
            score["hunter"] += 1

    # Q6: Reaction to a win
    if len(answers) > 5:
        q6 = answers[5]
        if q6 == "A":
            score["guardian"] += 2
        elif q6 == "B":
            score["hunter"] += 2
        elif q6 == "C":
            score["architect"] += 3

    # Q7: Engagement style
    if len(answers) > 6:
        q7 = answers[6]
        if q7 == "A":
            score["hunter"] += 3
        elif q7 == "B":
            score["architect"] += 2
            score["quant"] += 1
        elif q7 == "C":
            score["guardian"] += 3

    return max(score, key=score.get)


def get_level_for_xp(xp: int) -> dict:
    for lvl in reversed(LEVELS):
        if xp >= lvl["min_xp"]:
            return lvl
    return LEVELS[0]

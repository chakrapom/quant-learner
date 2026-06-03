from sqlalchemy import create_engine, Column, String, Integer, Float, JSON, DateTime, ForeignKey, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship
from datetime import datetime
import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./quantlearner.db")

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    profile_type = Column(String, nullable=True)
    level = Column(Integer, default=1)
    xp = Column(Integer, default=0)
    quiz_answers = Column(JSON, nullable=True)
    badges = Column(JSON, default=list)
    streak_days = Column(Integer, default=0)
    last_active = Column(DateTime, default=datetime.utcnow)
    lab_completions = Column(JSON, default=list)
    active_saved_profile_id = Column(String, nullable=True)

    strategies = relationship("Strategy", back_populates="user")
    backtests = relationship("Backtest", back_populates="user")
    portfolio = relationship("Portfolio", back_populates="user", uselist=False)
    baskets = relationship("Basket", back_populates="user")
    saved_profiles = relationship("SavedProfile", back_populates="user", foreign_keys="SavedProfile.user_id")


class SavedProfile(Base):
    __tablename__ = "saved_profiles"
    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"))
    name = Column(String, default="My Profile")
    profile_type = Column(String)
    quiz_answers = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="saved_profiles", foreign_keys=[user_id])


class Strategy(Base):
    __tablename__ = "strategies"
    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"))
    name = Column(String)
    buy_rules = Column(JSON, default=list)
    sell_rules = Column(JSON, default=list)
    risk_settings = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="strategies")
    backtests = relationship("Backtest", back_populates="strategy")


class Backtest(Base):
    __tablename__ = "backtests"
    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"))
    strategy_id = Column(String, ForeignKey("strategies.id"), nullable=True)
    ticker = Column(String)
    date_range = Column(String)
    results = Column(JSON)
    run_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="backtests")
    strategy = relationship("Strategy", back_populates="backtests")


class Portfolio(Base):
    __tablename__ = "portfolio"
    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), unique=True)
    cash = Column(Float, default=10000.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="portfolio")
    positions = relationship("Position", back_populates="portfolio")
    trades = relationship("Trade", back_populates="portfolio")
    snapshots = relationship("PortfolioSnapshot", back_populates="portfolio")


class Basket(Base):
    __tablename__ = "baskets"
    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"))
    name = Column(String, default="New Basket")
    strategy_id = Column(String, ForeignKey("strategies.id"), nullable=True)
    cash = Column(Float, default=10000.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="baskets")
    strategy = relationship("Strategy")
    positions = relationship("BasketPosition", back_populates="basket", cascade="all, delete-orphan")
    trades = relationship("BasketTrade", back_populates="basket", cascade="all, delete-orphan")
    snapshots = relationship("BasketSnapshot", back_populates="basket", cascade="all, delete-orphan")


class BasketPosition(Base):
    __tablename__ = "basket_positions"
    id = Column(String, primary_key=True)
    basket_id = Column(String, ForeignKey("baskets.id"))
    ticker = Column(String)
    shares = Column(Float)
    avg_cost = Column(Float)
    opened_at = Column(DateTime, default=datetime.utcnow)
    current_price = Column(Float, nullable=True)

    basket = relationship("Basket", back_populates="positions")


class BasketTrade(Base):
    __tablename__ = "basket_trades"
    id = Column(String, primary_key=True)
    basket_id = Column(String, ForeignKey("baskets.id"))
    ticker = Column(String)
    action = Column(String)
    shares = Column(Float)
    price = Column(Float)
    pnl = Column(Float, nullable=True)
    reason = Column(Text, nullable=True)
    executed_at = Column(DateTime, default=datetime.utcnow)

    basket = relationship("Basket", back_populates="trades")


class BasketSnapshot(Base):
    __tablename__ = "basket_snapshots"
    id = Column(String, primary_key=True)
    basket_id = Column(String, ForeignKey("baskets.id"))
    total_value = Column(Float)
    cash = Column(Float)
    positions_value = Column(Float)
    recorded_at = Column(DateTime, default=datetime.utcnow)

    basket = relationship("Basket", back_populates="snapshots")


class Position(Base):
    __tablename__ = "positions"
    id = Column(String, primary_key=True)
    portfolio_id = Column(String, ForeignKey("portfolio.id"))
    ticker = Column(String)
    shares = Column(Float)
    avg_cost = Column(Float)
    opened_at = Column(DateTime, default=datetime.utcnow)
    current_price = Column(Float, nullable=True)

    portfolio = relationship("Portfolio", back_populates="positions")


class Trade(Base):
    __tablename__ = "trades"
    id = Column(String, primary_key=True)
    portfolio_id = Column(String, ForeignKey("portfolio.id"))
    ticker = Column(String)
    action = Column(String)
    shares = Column(Float)
    price = Column(Float)
    pnl = Column(Float, nullable=True)
    reason = Column(Text, nullable=True)
    executed_at = Column(DateTime, default=datetime.utcnow)

    portfolio = relationship("Portfolio", back_populates="trades")


class PortfolioSnapshot(Base):
    __tablename__ = "portfolio_snapshots"
    id = Column(String, primary_key=True)
    portfolio_id = Column(String, ForeignKey("portfolio.id"))
    total_value = Column(Float)
    cash = Column(Float)
    positions_value = Column(Float)
    recorded_at = Column(DateTime, default=datetime.utcnow)

    portfolio = relationship("Portfolio", back_populates="snapshots")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    Base.metadata.create_all(bind=engine)
    # Apply any column migrations that SQLAlchemy doesn't handle automatically
    _migrate_columns()


def _migrate_columns():
    """Add columns that were introduced after the initial schema."""
    migrations = [
        ("users", "active_saved_profile_id", "TEXT"),
    ]
    from sqlalchemy import inspect, text
    inspector = inspect(engine)
    with engine.connect() as conn:
        for table, column, col_type in migrations:
            existing = [c["name"] for c in inspector.get_columns(table)]
            if column not in existing:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {col_type}"))
                conn.commit()

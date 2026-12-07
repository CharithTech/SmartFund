import unittest
from decimal import Decimal

from app.services.financial_preparation import (
    prepare_financial_amount,
    prepare_investment_range,
)
from app.services.normalization import (
    normalize_funding_stage,
    normalize_geography,
    normalize_sector,
    normalize_text,
    parse_preference_values,
)


class NormalizationTests(unittest.TestCase):
    def test_general_text_normalization(self):
        self.assertEqual(normalize_text("  Health   Technology  "), "health technology")
        self.assertIsNone(normalize_text("   "))
        self.assertIsNone(normalize_text(None))
        self.assertEqual(normalize_text("ＡＩ"), "ai")

    def test_sector_aliases(self):
        self.assertEqual(normalize_sector("  FinTech "), "fintech")
        self.assertEqual(normalize_sector("Financial Technology"), "fintech")
        self.assertEqual(normalize_sector("AI"), "artificial intelligence")
        self.assertEqual(normalize_sector("E-commerce"), "ecommerce")
        self.assertEqual(normalize_sector("ClimateTech"), "climatetech")

    def test_funding_stage_aliases(self):
        self.assertEqual(normalize_funding_stage("Pre-seed"), "pre-seed")
        self.assertEqual(normalize_funding_stage("Seed Stage"), "seed")
        self.assertEqual(normalize_funding_stage("Series-A"), "series-a")

    def test_geography_aliases(self):
        self.assertEqual(normalize_geography("Bangalore"), "bengaluru")
        self.assertEqual(normalize_geography("Bombay"), "mumbai")
        self.assertEqual(normalize_geography("Hyderabad"), "hyderabad")

    def test_preference_values_and_duplicates(self):
        self.assertEqual(
            parse_preference_values("preferred_sectors", "FinTech, AI; FinTech"),
            ["fintech", "artificial intelligence"],
        )
        self.assertEqual(
            parse_preference_values("preferred_stages", "Pre Seed\nSeed"),
            ["pre-seed", "seed"],
        )
        self.assertEqual(
            parse_preference_values("preferred_geography", "Hyderabad, Telangana, India"),
            ["hyderabad, telangana, india"],
        )
        self.assertIsNone(parse_preference_values("preferred_sectors", "  "))


class FinancialPreparationTests(unittest.TestCase):
    def test_null_zero_and_positive(self):
        self.assertEqual(prepare_financial_amount(None)["status"], "null")
        self.assertEqual(prepare_financial_amount("0")["status"], "zero")
        self.assertEqual(prepare_financial_amount("500000.50")["value"], Decimal("500000.50"))

    def test_invalid_values(self):
        for value in ("NaN", "Infinity", "1.234", "10000000000000000", True, False):
            self.assertEqual(prepare_financial_amount(value)["status"], "invalid")
        self.assertEqual(prepare_financial_amount("-1")["status"], "negative")

    def test_currency_status(self):
        prepared = prepare_financial_amount("500000", currency_verified=True)
        self.assertEqual(prepared["currency"], "INR")
        self.assertIsNone(prepare_financial_amount("500000")["currency"])

    def test_investment_range(self):
        self.assertEqual(
            prepare_investment_range("500000", "2000000")["status"],
            "valid",
        )
        self.assertEqual(
            prepare_investment_range("3000000", "2000000")["status"],
            "invalid_range",
        )
        self.assertEqual(
            prepare_investment_range(None, "2000000")["status"],
            "valid",
        )


if __name__ == "__main__":
    unittest.main()

package com.wayfarer.travelplanner;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends Activity {
    private static final int INK = Color.rgb(28, 48, 44);
    private static final int MUTED = Color.rgb(111, 128, 121);
    private static final int GREEN = Color.rgb(36, 122, 104);
    private static final int PALE_GREEN = Color.rgb(230, 243, 237);
    private static final int PAGE = Color.rgb(245, 247, 245);
    private static final String[] INTERESTS = {
            "Nature", "Food", "Culture", "Adventure", "Shopping", "Relaxation"
    };

    private EditText destinationInput;
    private EditText daysInput;
    private EditText budgetInput;
    private String pace = "Balanced";
    private final Set<String> selectedInterests = new HashSet<>();
    private LinearLayout resultsContainer;
    private String generatedItinerary = "";
    private List<ActivityIdea> ideas;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(PAGE);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        ideas = loadActivityIdeas();
        buildScreen();
        restoreSavedTrip();
    }

    private List<ActivityIdea> loadActivityIdeas() {
        try (InputStream input = getAssets().open("activities.json");
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int length;
            while ((length = input.read(buffer)) != -1) {
                output.write(buffer, 0, length);
            }
            JSONArray entries = new JSONArray(new String(output.toByteArray(), StandardCharsets.UTF_8));
            List<ActivityIdea> result = new ArrayList<>();
            for (int i = 0; i < entries.length(); i++) {
                JSONObject entry = entries.getJSONObject(i);
                result.add(new ActivityIdea(
                        entry.getString("name"),
                        entry.getString("category"),
                        entry.getInt("cost"),
                        entry.getInt("effort"),
                        entry.getString("description"),
                        entry.getString("emoji")));
            }
            if (result.isEmpty()) {
                throw new IllegalStateException("The shared activity catalog is empty");
            }
            return result;
        } catch (IOException | JSONException exception) {
            throw new IllegalStateException("Unable to load the shared activity catalog", exception);
        }
    }

    private void buildScreen() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(PAGE);
        scroll.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(0, insets.getSystemWindowInsetTop(), 0, insets.getSystemWindowInsetBottom());
            return insets;
        });

        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(20), dp(14), dp(20), dp(36));
        scroll.addView(page);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.VERTICAL);
        header.setPadding(dp(22), dp(22), dp(22), dp(24));
        header.setBackground(background(Color.rgb(20, 59, 55), 22));
        page.addView(header, matchWrap());

        TextView brand = text("✦  WAYFARER", 13, Color.rgb(165, 218, 196), true);
        brand.setLetterSpacing(0.09f);
        header.addView(brand);
        TextView title = text("Your next trip,\nthoughtfully planned.", 29, Color.WHITE, true);
        title.setPadding(0, dp(15), 0, dp(8));
        header.addView(title);
        TextView subtitle = text("A personal itinerary that fits your pace, interests, and budget.", 14,
                Color.rgb(213, 230, 222), false);
        subtitle.setLineSpacing(dp(3), 1f);
        header.addView(subtitle);

        LinearLayout form = card(page);
        form.addView(sectionTitle("Let's plan your escape"));
        form.addView(label("WHERE TO?"));
        destinationInput = input("e.g. Kyoto, Japan", InputType.TYPE_CLASS_TEXT);
        form.addView(destinationInput, matchWrap());

        LinearLayout twoFields = new LinearLayout(this);
        twoFields.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams rowParams = matchWrap();
        rowParams.topMargin = dp(15);
        form.addView(twoFields, rowParams);

        LinearLayout daysColumn = new LinearLayout(this);
        daysColumn.setOrientation(LinearLayout.VERTICAL);
        twoFields.addView(daysColumn, new LinearLayout.LayoutParams(0, -2, 1f));
        daysColumn.addView(label("TRIP LENGTH"));
        daysInput = input("3", InputType.TYPE_CLASS_NUMBER);
        daysColumn.addView(daysInput);

        View gap = new View(this);
        twoFields.addView(gap, new LinearLayout.LayoutParams(dp(12), 1));

        LinearLayout budgetColumn = new LinearLayout(this);
        budgetColumn.setOrientation(LinearLayout.VERTICAL);
        twoFields.addView(budgetColumn, new LinearLayout.LayoutParams(0, -2, 1f));
        budgetColumn.addView(label("BUDGET · USD"));
        budgetInput = input("600", InputType.TYPE_CLASS_NUMBER);
        budgetColumn.addView(budgetInput);

        LinearLayout paceRow = new LinearLayout(this);
        paceRow.setOrientation(LinearLayout.HORIZONTAL);
        paceRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams paceParams = matchWrap();
        paceParams.topMargin = dp(18);
        form.addView(paceRow, paceParams);
        paceRow.addView(label("YOUR PACE"));
        View paceSpacer = new View(this);
        paceRow.addView(paceSpacer, new LinearLayout.LayoutParams(0, 1, 1f));
        for (String option : new String[]{"Relaxed", "Balanced", "Packed"}) {
            Button paceButton = chip(option, option.equals(pace));
            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(-2, dp(38));
            chipParams.leftMargin = dp(5);
            paceRow.addView(paceButton, chipParams);
            paceButton.setOnClickListener(v -> {
                pace = option;
                updatePaceButtons(paceRow);
            });
        }

        LinearLayout interestBlock = new LinearLayout(this);
        interestBlock.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams interestParams = matchWrap();
        interestParams.topMargin = dp(18);
        form.addView(interestBlock, interestParams);
        interestBlock.addView(label("WHAT DO YOU LOVE?  ·  PICK A FEW"));
        LinearLayout firstInterestRow = interestRow();
        LinearLayout secondInterestRow = interestRow();
        interestBlock.addView(firstInterestRow);
        interestBlock.addView(secondInterestRow);
        for (int i = 0; i < INTERESTS.length; i++) {
            String interest = INTERESTS[i];
            Button interestChip = chip(interest, selectedInterests.contains(interest));
            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(0, dp(40), 1f);
            chipParams.rightMargin = i % 3 == 2 ? 0 : dp(7);
            chipParams.topMargin = dp(8);
            (i < 3 ? firstInterestRow : secondInterestRow).addView(interestChip, chipParams);
            interestChip.setOnClickListener(v -> {
                if (!selectedInterests.add(interest)) selectedInterests.remove(interest);
                styleChip(interestChip, selectedInterests.contains(interest));
            });
        }

        Button generate = primaryButton("✦   Build my itinerary");
        LinearLayout.LayoutParams generateParams = matchWrap();
        generateParams.topMargin = dp(22);
        form.addView(generate, generateParams);
        generate.setOnClickListener(v -> generateItinerary());

        resultsContainer = new LinearLayout(this);
        resultsContainer.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams resultParams = matchWrap();
        resultParams.topMargin = dp(4);
        page.addView(resultsContainer, resultParams);

        setContentView(scroll);
    }

    private void generateItinerary() {
        String destination = destinationInput.getText().toString().trim();
        if (destination.isEmpty()) {
            destinationInput.setError("Add a destination to get started");
            destinationInput.requestFocus();
            return;
        }
        int days = parseBounded(daysInput, 3, 1, 14, "Trip length must be 1–14 days");
        int budget = parseBounded(budgetInput, 600, 25, 100000, "Enter a budget of at least $25");
        if (days < 0 || budget < 0) return;

        List<ActivityIdea> picks = optimize(days, budget);
        int estimatedTotal = 0;
        for (ActivityIdea idea : picks) estimatedTotal += idea.cost;

        resultsContainer.removeAllViews();
        LinearLayout heading = new LinearLayout(this);
        heading.setOrientation(LinearLayout.VERTICAL);
        heading.setPadding(dp(3), dp(18), dp(3), dp(12));
        resultsContainer.addView(heading);
        heading.addView(text("A little inspiration for", 14, MUTED, false));
        TextView destinationTitle = text(destination, 25, INK, true);
        destinationTitle.setPadding(0, dp(2), 0, dp(3));
        heading.addView(destinationTitle);
        heading.addView(text(days + (days == 1 ? " day" : " days") + "  ·  " + pace.toLowerCase(Locale.ROOT)
                + " pace  ·  $" + estimatedTotal + " estimated activity spend", 13, GREEN, true));

        LinearLayout note = card(resultsContainer);
        note.setBackground(background(PALE_GREEN, 16));
        note.addView(text("PERSONALIZED FOR YOU", 11, GREEN, true));
        TextView noteBody = text(buildPersonalizationNote(estimatedTotal, budget), 13, INK, false);
        noteBody.setPadding(0, dp(6), 0, 0);
        noteBody.setLineSpacing(dp(3), 1f);
        note.addView(noteBody);

        int perDay = picks.size() / days;
        int remainder = picks.size() % days;
        StringBuilder itinerary = new StringBuilder("My ").append(days).append("-day trip to ")
                .append(destination).append("\nEstimated activity spend: $").append(estimatedTotal).append("\n");
        int index = 0;
        for (int day = 1; day <= days; day++) {
            LinearLayout dayCard = card(resultsContainer);
            TextView dayTitle = text(String.format(Locale.getDefault(), "DAY %02d", day), 12, GREEN, true);
            dayCard.addView(dayTitle);
            int count = perDay + (day <= remainder ? 1 : 0);
            for (int slot = 0; slot < count; slot++) {
                ActivityIdea idea = picks.get(index++);
                addIdea(dayCard, idea, destination, slot);
                itinerary.append("\nDay ").append(day).append(" · ").append(idea.name)
                        .append(" ($").append(idea.cost).append(")");
            }
        }
        generatedItinerary = itinerary.toString();

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        Button save = secondaryButton("♡  Save trip");
        Button share = secondaryButton("↗  Share");
        LinearLayout.LayoutParams actionButtonParams = new LinearLayout.LayoutParams(0, dp(48), 1f);
        actionButtonParams.rightMargin = dp(6);
        actions.addView(save, actionButtonParams);
        LinearLayout.LayoutParams shareParams = new LinearLayout.LayoutParams(0, dp(48), 1f);
        shareParams.leftMargin = dp(6);
        actions.addView(share, shareParams);
        LinearLayout.LayoutParams actionsParams = matchWrap();
        actionsParams.topMargin = dp(12);
        resultsContainer.addView(actions, actionsParams);
        save.setOnClickListener(v -> {
            getPreferences(MODE_PRIVATE).edit().putString("saved_itinerary", generatedItinerary).apply();
            Toast.makeText(this, "Trip saved on this device", Toast.LENGTH_SHORT).show();
        });
        share.setOnClickListener(v -> {
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("text/plain");
            intent.putExtra(Intent.EXTRA_SUBJECT, "My trip to " + destination);
            intent.putExtra(Intent.EXTRA_TEXT, generatedItinerary);
            startActivity(Intent.createChooser(intent, "Share your itinerary"));
        });
    }

    private List<ActivityIdea> optimize(int days, int budget) {
        int activitiesPerDay = pace.equals("Relaxed") ? 2 : pace.equals("Packed") ? 4 : 3;
        int count = Math.min(days * activitiesPerDay, 42);
        int spendCeiling = Math.max(25, budget);
        List<ActivityIdea> ranked = new ArrayList<>(ideas);
        Collections.sort(ranked, new Comparator<ActivityIdea>() {
            @Override
            public int compare(ActivityIdea first, ActivityIdea second) {
                return Double.compare(score(second, spendCeiling, days), score(first, spendCeiling, days));
            }
        });

        List<ActivityIdea> picks = new ArrayList<>();
        Set<String> used = new HashSet<>();
        int spent = 0;
        for (int slot = 0; slot < count; slot++) {
            ActivityIdea best = null;
            double bestScore = -Double.MAX_VALUE;
            for (ActivityIdea idea : ranked) {
                if (used.contains(idea.name)) continue;
                int remainingSlots = count - slot - 1;
                int remainingBudget = spendCeiling - spent;
                int reserve = remainingSlots * 5;
                if (idea.cost > remainingBudget - reserve && remainingBudget >= 25) continue;
                double candidateScore = score(idea, spendCeiling, days);
                if (slot > 0 && idea.category.equals(picks.get(slot - 1).category)) candidateScore -= 2.8;
                if (slot > 1 && idea.category.equals(picks.get(slot - 2).category)) candidateScore -= 1.4;
                if (candidateScore > bestScore) {
                    best = idea;
                    bestScore = candidateScore;
                }
            }
            if (best == null) {
                for (ActivityIdea idea : ranked) {
                    if (!used.contains(idea.name)) {
                        best = idea;
                        break;
                    }
                }
            }
            if (best == null) break;
            picks.add(best);
            used.add(best.name);
            spent += best.cost;
        }
        return picks;
    }

    private double score(ActivityIdea idea, int budget, int days) {
        double result = selectedInterests.isEmpty() ? 1 : selectedInterests.contains(idea.category) ? 8 : 0;
        double dailyBudget = budget / (double) days;
        result += idea.cost <= dailyBudget * 0.30 ? 2.5
                : idea.cost <= dailyBudget * 0.55 ? 1.1 : -idea.cost / Math.max(25.0, dailyBudget);
        if (pace.equals("Relaxed")) result += idea.effort == 1 || idea.effort == 2 ? 2 : -1;
        else if (pace.equals("Packed")) result += idea.effort >= 3 ? 1.6 : 0;
        else result += idea.effort == 3 ? 1 : 0;
        return result;
    }

    private String buildPersonalizationNote(int estimated, int budget) {
        String match = selectedInterests.isEmpty()
                ? "a mix of local experiences"
                : android.text.TextUtils.join(", ", selectedInterests);
        String budgetNote = estimated <= budget
                ? "Activity estimates fit within your $" + budget + " budget."
                : "A few ideas may stretch your $" + budget + " activity budget.";
        return "Balanced around " + match + " and your " + pace.toLowerCase(Locale.ROOT)
                + " pace. " + budgetNote + " Costs are rough USD estimates; confirm local prices and opening times.";
    }

    private void addIdea(LinearLayout parent, ActivityIdea idea, String destination, int slot) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.TOP);
        LinearLayout.LayoutParams rowParams = matchWrap();
        rowParams.topMargin = dp(15);
        parent.addView(row, rowParams);

        TextView emoji = text(idea.emoji, 23, INK, false);
        emoji.setGravity(Gravity.CENTER);
        row.addView(emoji, new LinearLayout.LayoutParams(dp(42), dp(42)));

        LinearLayout details = new LinearLayout(this);
        details.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams detailParams = new LinearLayout.LayoutParams(0, -2, 1f);
        detailParams.leftMargin = dp(10);
        row.addView(details, detailParams);
        TextView name = text(idea.name, 15, INK, true);
        details.addView(name);
        TextView description = text(idea.description, 12, MUTED, false);
        description.setPadding(0, dp(3), 0, dp(5));
        details.addView(description);
        String time = slot == 0 ? "MORNING" : slot == 1 ? "AFTERNOON" : slot == 2 ? "EVENING" : "FLEX TIME";
        details.addView(text(time + "  ·  " + idea.category.toUpperCase(Locale.ROOT) + "  ·  ~$" + idea.cost,
                10, GREEN, true));

        Button mapButton = new Button(this);
        mapButton.setText("↗");
        mapButton.setTextColor(GREEN);
        mapButton.setTextSize(15);
        mapButton.setMinWidth(0);
        mapButton.setMinimumWidth(0);
        mapButton.setPadding(0, 0, 0, 0);
        mapButton.setBackground(background(PALE_GREEN, 24));
        row.addView(mapButton, new LinearLayout.LayoutParams(dp(38), dp(38)));
        mapButton.setOnClickListener(v -> openMapSearch(idea.name + " in " + destination));
        View divider = new View(this);
        divider.setBackgroundColor(Color.rgb(235, 239, 236));
        LinearLayout.LayoutParams dividerParams = matchWrap();
        dividerParams.topMargin = dp(12);
        parent.addView(divider, dividerParams);
    }

    private void openMapSearch(String query) {
        String encoded = Uri.encode(query);
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + encoded));
            if (intent.resolveActivity(getPackageManager()) != null) {
                startActivity(intent);
            } else {
                Intent browser = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/search/?api=1&query=" + encoded));
                startActivity(browser);
            }
        } catch (android.content.ActivityNotFoundException exception) {
            Toast.makeText(this, "Couldn't open maps for this activity", Toast.LENGTH_SHORT).show();
        }
    }

    private int parseBounded(EditText field, int fallback, int min, int max, String error) {
        String value = field.getText().toString().trim();
        if (value.isEmpty()) value = String.valueOf(fallback);
        try {
            int parsed = Integer.parseInt(value);
            if (parsed < min || parsed > max) {
                field.setError(error);
                field.requestFocus();
                return -1;
            }
            return parsed;
        } catch (NumberFormatException exception) {
            field.setError(error);
            field.requestFocus();
            return -1;
        }
    }

    private void restoreSavedTrip() {
        String saved = getPreferences(MODE_PRIVATE).getString("saved_itinerary", null);
        if (saved == null) return;
        TextView savedTitle = text("YOUR SAVED TRIP", 12, GREEN, true);
        LinearLayout savedCard = card(resultsContainer);
        savedCard.addView(savedTitle);
        TextView itinerary = text(saved, 13, INK, false);
        itinerary.setPadding(0, dp(9), 0, 0);
        itinerary.setLineSpacing(dp(4), 1f);
        savedCard.addView(itinerary);
    }

    private void updatePaceButtons(LinearLayout row) {
        for (int i = 1; i < row.getChildCount(); i++) {
            View child = row.getChildAt(i);
            if (child instanceof Button) {
                Button button = (Button) child;
                styleChip(button, button.getText().toString().equals(pace));
            }
        }
    }

    private LinearLayout card(LinearLayout parent) {
        LinearLayout result = new LinearLayout(this);
        result.setOrientation(LinearLayout.VERTICAL);
        result.setPadding(dp(17), dp(17), dp(17), dp(17));
        result.setBackground(background(Color.WHITE, 18));
        LinearLayout.LayoutParams params = matchWrap();
        params.topMargin = dp(12);
        parent.addView(result, params);
        return result;
    }

    private LinearLayout interestRow() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        return row;
    }

    private TextView sectionTitle(String value) {
        TextView view = text(value, 20, INK, true);
        view.setPadding(0, 0, 0, dp(17));
        return view;
    }

    private TextView label(String value) {
        TextView view = text(value, 10, MUTED, true);
        view.setLetterSpacing(0.06f);
        view.setPadding(0, 0, 0, dp(7));
        return view;
    }

    private EditText input(String hint, int inputType) {
        EditText field = new EditText(this);
        field.setSingleLine(true);
        field.setTextSize(15);
        field.setTextColor(INK);
        field.setHintTextColor(Color.rgb(160, 171, 166));
        field.setHint(hint);
        field.setInputType(inputType);
        field.setPadding(dp(12), 0, dp(12), 0);
        field.setBackground(background(Color.rgb(248, 250, 248), 12));
        field.setSelectAllOnFocus(false);
        field.setMinimumHeight(dp(48));
        return field;
    }

    private Button chip(String value, boolean selected) {
        Button button = new Button(this);
        button.setText(value);
        button.setTextSize(11);
        button.setAllCaps(false);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setMinHeight(0);
        button.setMinimumHeight(0);
        button.setPadding(dp(8), 0, dp(8), 0);
        styleChip(button, selected);
        return button;
    }

    private void styleChip(Button button, boolean selected) {
        button.setTextColor(selected ? Color.WHITE : INK);
        button.setBackground(background(selected ? GREEN : Color.rgb(246, 248, 246), 20));
    }

    private Button primaryButton(String value) {
        Button button = new Button(this);
        button.setText(value);
        button.setTextColor(Color.WHITE);
        button.setTextSize(15);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setAllCaps(false);
        button.setMinHeight(0);
        button.setMinimumHeight(dp(52));
        button.setBackground(background(GREEN, 14));
        return button;
    }

    private Button secondaryButton(String value) {
        Button button = new Button(this);
        button.setText(value);
        button.setTextColor(GREEN);
        button.setTextSize(13);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setAllCaps(false);
        button.setMinHeight(0);
        button.setMinimumHeight(0);
        button.setBackground(background(Color.WHITE, 13));
        return button;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return view;
    }

    private GradientDrawable background(int color, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(radius));
        return drawable;
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(-1, -2);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static final class ActivityIdea {
        final String name;
        final String category;
        final int cost;
        final int effort;
        final String description;
        final String emoji;

        ActivityIdea(String name, String category, int cost, int effort, String description, String emoji) {
            this.name = name;
            this.category = category;
            this.cost = cost;
            this.effort = effort;
            this.description = description;
            this.emoji = emoji;
        }
    }
}

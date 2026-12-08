import { DiningHall, MealId, MEALS } from "./types"

export function getAvailableMeals(hall: DiningHall, date: string){
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const showBrunch = (day === 0 || day === 6) && (hall.id === "hampshire" || hall.id === "franklin");
  return MEALS.filter((meal) => !hall.meals || hall.meals.includes(meal.id))
              .filter((meal) => !showBrunch || meal.id !== "breakfast")
              .map((meal) => showBrunch && meal.id === "lunch" ? { ...meal, label: "Brunch" } : meal);
}

export function getCurrentMeal(hall: DiningHall, date: string): MealId{
    const meals = getAvailableMeals(hall, date);
    const time = new Date().toLocaleTimeString("en-GB", {
        timeZone: "America/New_York",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    });
    if(time>="21:00" && meals.some((meal) => meal.id === "late-night")){
        return "late-night";
    }
    if(time>="16:30" && meals.some((meal) => meal.id === "dinner")){
        return "dinner";
    }
    if (time<"11:00" && meals.some((meal) => meal.id === "breakfast")){
        return "breakfast";
    }
    return meals.find((meal) => meal.id === "lunch")?.id ?? meals[0]?.id ?? "lunch";
}

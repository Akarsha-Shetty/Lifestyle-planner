
console.log("Lifestyle Planner is ready!");

// SUPABASE CONNECTION
const SUPABASE_URL = "https://kdvucrknqylhkfledqhj.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_m24f7EPvgNapJXl62gfLig_yqRYy1_0";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let activeSupabaseUser = null;
let remoteSyncReady = false;
const originalLocalSetItem = localStorage.setItem.bind(localStorage);
const originalLocalRemoveItem = localStorage.removeItem.bind(localStorage);

const authContainer = document.querySelector("#auth-container");
const appContainer = document.querySelector("#app-container");
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const showRegisterButton = document.querySelector("#show-register");
const showLoginButton = document.querySelector("#show-login");
const loginMessage = document.querySelector("#login-message");
const registerMessage = document.querySelector("#register-message");
const logoutButton = document.querySelector("#logout-button");
const profileName = document.querySelector("#profile-name");
const dashboardGreeting = document.querySelector("#dashboard-greeting");


// Keep the existing localStorage-based features working, while syncing records to Supabase.
localStorage.setItem = function(key, value) {
    originalLocalSetItem(key, value);
    if (remoteSyncReady && activeSupabaseUser && key.startsWith("taskplanner-") && !["taskplanner-session", "taskplanner-users"].includes(key)) {
        syncRecordToSupabase(key, value);
    }
};
localStorage.removeItem = function(key) {
    originalLocalRemoveItem(key);
    if (remoteSyncReady && activeSupabaseUser && key.startsWith("taskplanner-") && !["taskplanner-session", "taskplanner-users"].includes(key)) {
        deleteRecordFromSupabase(key);
    }
};

async function syncRecordToSupabase(category, rawValue) {
    try {
        const parsed = JSON.parse(rawValue);
        // The table has no unique category constraint; replace this user's category record.
        await supabaseClient.from("planner_data").delete().eq("user_id", activeSupabaseUser.id).eq("category", category);
        const { error } = await supabaseClient.from("planner_data").insert({ user_id: activeSupabaseUser.id, category, data: parsed });
        if (error) console.error("Supabase save failed:", error.message);
    } catch (error) { console.error("Supabase sync error:", error); }
}
async function deleteRecordFromSupabase(category) {
    const { error } = await supabaseClient.from("planner_data").delete().eq("user_id", activeSupabaseUser.id).eq("category", category);
    if (error) console.error("Supabase delete failed:", error.message);
}
async function loadUserRecordsFromSupabase(userId) {
    const { data, error } = await supabaseClient.from("planner_data").select("category,data").eq("user_id", userId);
    if (error) { console.error("Supabase load failed:", error.message); return; }
    if (data && data.length) {
        data.forEach(record => originalLocalSetItem(record.category, JSON.stringify(record.data)));
    } else {
        // First login: migrate existing browser records into the signed-in user's database.
        const keys = Object.keys(localStorage).filter(key => key.startsWith("taskplanner-") && !["taskplanner-session", "taskplanner-users"].includes(key));
        for (const key of keys) await syncRecordToSupabase(key, localStorage.getItem(key));
    }
    remoteSyncReady = true;
}

showRegisterButton.addEventListener("click", function() {
    loginForm.classList.add("hidden"); registerForm.classList.remove("hidden");
    loginMessage.textContent = ""; registerMessage.textContent = "";
});
showLoginButton.addEventListener("click", function() {
    registerForm.classList.add("hidden"); loginForm.classList.remove("hidden");
    loginMessage.textContent = ""; registerMessage.textContent = "";
});

registerForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    registerMessage.textContent = "Creating account...";
    const name = document.querySelector("#register-name").value.trim();
    const email = document.querySelector("#register-email").value.trim().toLowerCase();
    const password = document.querySelector("#register-password").value;
    const confirmPassword = document.querySelector("#confirm-password").value;
    if (password !== confirmPassword) { registerMessage.textContent = "Passwords do not match."; return; }
    const { data, error } = await supabaseClient.auth.signUp({ email, password, options: { data: { full_name: name } } });
    if (error) { registerMessage.textContent = error.message; return; }
    registerForm.reset();
    registerMessage.textContent = data.session ? "Account created! You can now log in." : "Account created. Check your email to verify it, then log in.";
    registerForm.classList.add("hidden"); loginForm.classList.remove("hidden");
});
loginForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    loginMessage.textContent = "Logging in...";
    const email = document.querySelector("#login-email").value.trim().toLowerCase();
    const password = document.querySelector("#login-password").value;
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) { loginMessage.textContent = error.message; return; }
    await openDashboard(data.user);
});
async function openDashboard(user) {
    activeSupabaseUser = user;
    remoteSyncReady = false;
    await loadUserRecordsFromSupabase(user.id);
    const name = user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "User";
    authContainer.classList.add("hidden"); appContainer.classList.remove("hidden");
    profileName.textContent = name;
    dashboardGreeting.textContent = "Welcome back, " + name;
    updateDashboard();
}
logoutButton.addEventListener("click", async function() {
    remoteSyncReady = false; activeSupabaseUser = null;
    await supabaseClient.auth.signOut();
    appContainer.classList.add("hidden"); authContainer.classList.remove("hidden");
    loginForm.reset(); loginMessage.textContent = "";
});
async function initializeSupabaseAuth() {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) console.error("Session check failed:", error.message);
    if (data.session?.user) await openDashboard(data.session.user);
}

/* =================================
   10. DASHBOARD DATE
================================= */

function updateDate() {

    const dateElement = document.querySelector("#today-date");

    const today = new Date();

    const options = {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
    };

    dateElement.textContent = today.toLocaleDateString(
        "en-IN",
        options
    );

}


/* =================================
   11. UPDATE DASHBOARD
================================= */

function updateDashboard() {

    // Update today's date

    updateDate();


    // Get stored data

    const tasks = JSON.parse(
        localStorage.getItem("taskplanner-tasks")
    ) || [];

    const meals = JSON.parse(
        localStorage.getItem("taskplanner-meals")
    ) || [];

    const activities = JSON.parse(
        localStorage.getItem("taskplanner-activities")
    ) || [];

    const budget = JSON.parse(
        localStorage.getItem("taskplanner-budget")
    ) || {
        total: 0,
        expenses: []
    };


    // TASKS

    const totalTasks = tasks.length;

    const completedTasks = tasks.filter(function(task) {

        return task.completed === true;

    }).length;


    document.querySelector("#total-tasks").textContent =
        totalTasks;

    document.querySelector("#task-summary").textContent =
        completedTasks + " of " + totalTasks + " completed";


    // TASK PROGRESS

    let taskPercentage = 0;

    if (totalTasks > 0) {

        taskPercentage = Math.round(
            (completedTasks / totalTasks) * 100
        );

    }


    document.querySelector("#task-progress").style.width =
        taskPercentage + "%";


    // MEALS

    document.querySelector("#total-meals").textContent =
        meals.length;


    // ACTIVITIES

    document.querySelector("#total-activities").textContent =
        activities.length;


    // BUDGET

    const totalBudget = Number(budget.total) || 0;

    const totalExpenses = (budget.expenses || []).reduce(
        function(total, expense) {

            return total + Number(expense.amount || 0);

        },
        0
    );
    const remainingBudget = totalBudget - totalExpenses;


    document.querySelector("#remaining-budget").textContent =
        "₹" + remainingBudget.toLocaleString("en-IN");


    document.querySelector("#progress-percentage").textContent =
        taskPercentage + "%";

    document.querySelector("#daily-progress").style.width =
        taskPercentage + "%";

    const progressMessage = document.querySelector("#progress-message");


    if (totalTasks === 0) {

        progressMessage.textContent =
            "Start your day by adding a task.";

    }

    else if (taskPercentage === 100) {

        progressMessage.textContent =
            "Wonderful! You've completed all your tasks.";

    }

    else {

        progressMessage.textContent =
            "You're making progress. Keep going!";

    }

}

const taskForm = document.querySelector("#task-form");

const taskFormContainer = document.querySelector("#task-form-container");

const addTaskButton = document.querySelector("#add-task-button");

const cancelTaskButton = document.querySelector("#cancel-task-button");

const taskList = document.querySelector("#task-list");

const taskTitle = document.querySelector("#task-title");

const taskDescription = document.querySelector("#task-description");

const taskDate = document.querySelector("#task-date");

const taskPriority = document.querySelector("#task-priority");

const taskFormHeading = document.querySelector("#task-form-heading");


// Task editing and filtering

let editingTaskId = null;

let currentFilter = "All";


// =================================
// 13. GET AND SAVE TASKS
// =================================

function getTasks() {

    return JSON.parse(
        localStorage.getItem("taskplanner-tasks")
    ) || [];

}


function saveTasks(tasks) {

    localStorage.setItem(
        "taskplanner-tasks",
        JSON.stringify(tasks)
    );

}


// =================================
// 14. OPEN TASK FORM
// =================================

addTaskButton.addEventListener("click", function() {

    editingTaskId = null;

    taskForm.reset();

    taskFormHeading.textContent = "Add a New Task";

    taskFormContainer.classList.remove("hidden");

    taskTitle.focus();

});


// =================================
// 15. CLOSE TASK FORM
// =================================

cancelTaskButton.addEventListener("click", function() {

    taskFormContainer.classList.add("hidden");

    taskForm.reset();

    editingTaskId = null;

});


// =================================
// 16. ADD OR EDIT TASK
// =================================

taskForm.addEventListener("submit", function(event) {

    event.preventDefault();


    const title = taskTitle.value.trim();

    const description = taskDescription.value.trim();

    const date = taskDate.value;

    const priority = taskPriority.value;


    if (!title || !date) {

        alert("Please enter a task title and due date.");

        return;

    }


    const tasks = getTasks();


    // EDIT EXISTING TASK

    if (editingTaskId !== null) {

        const taskIndex = tasks.findIndex(function(task) {

            return task.id === editingTaskId;

        });


        if (taskIndex !== -1) {

            tasks[taskIndex].title = title;

            tasks[taskIndex].description = description;

            tasks[taskIndex].date = date;

            tasks[taskIndex].priority = priority;

        }

    }


    // ADD NEW TASK

    else {

        const newTask = {

            id: Date.now().toString(),

            title: title,

            description: description,

            date: date,

            priority: priority,

            completed: false

        };


        tasks.push(newTask);

    }


    // SAVE TASKS

    saveTasks(tasks);


    // RESET FORM

    taskForm.reset();

    taskFormContainer.classList.add("hidden");

    editingTaskId = null;


    // UPDATE TASK LIST AND DASHBOARD

    renderTasks();

    updateDashboard();

});


// =================================
// 17. DISPLAY TASKS
// =================================

function renderTasks() {

    const tasks = getTasks();


    // Filter tasks

    let filteredTasks = tasks;


    if (currentFilter === "Pending") {

        filteredTasks = tasks.filter(function(task) {

            return !task.completed;

        });

    }


    else if (currentFilter === "Completed") {

        filteredTasks = tasks.filter(function(task) {

            return task.completed;

        });

    }


    // Clear task list

    taskList.innerHTML = "";


    // Show empty message

    if (filteredTasks.length === 0) {

        const emptyMessage = document.createElement("p");

        emptyMessage.className = "empty-state";

        emptyMessage.textContent =
            currentFilter === "All"
                ? "No tasks yet. Add your first task!"
                : "No " + currentFilter.toLowerCase() + " tasks found.";


        taskList.appendChild(emptyMessage);

        return;

    }


    // Create task cards

    filteredTasks.forEach(function(task) {

        const taskItem = document.createElement("div");

        taskItem.className = "task-item";


        if (task.completed) {

            taskItem.classList.add("completed");

        }


        // Checkbox

        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";

        checkbox.className = "task-checkbox";

        checkbox.checked = task.completed;

        checkbox.setAttribute(
            "aria-label",
            "Mark " + task.title + " as completed"
        );


        checkbox.addEventListener("change", function() {

            toggleTask(task.id);

        });

        const taskDetails = document.createElement("div");

        taskDetails.className = "task-details";


        const taskHeading = document.createElement("h3");

        taskHeading.textContent = task.title;


        const taskDescriptionElement = document.createElement("p");

        taskDescriptionElement.textContent =
            task.description || "No description added.";
        const taskMeta = document.createElement("div");

        taskMeta.className = "task-meta";


        const dateBadge = document.createElement("span");

        dateBadge.className = "task-badge";

        dateBadge.textContent = "Due: " + task.date;


        const priorityBadge = document.createElement("span");

        priorityBadge.className = "task-badge";


        if (task.priority === "High") {

            priorityBadge.classList.add("priority-high");

        }

        else if (task.priority === "Medium") {

            priorityBadge.classList.add("priority-medium");

        }

        else {

            priorityBadge.classList.add("priority-low");

        }


        priorityBadge.textContent = task.priority + " Priority";


        taskMeta.appendChild(dateBadge);

        taskMeta.appendChild(priorityBadge);


        taskDetails.appendChild(taskHeading);

        taskDetails.appendChild(taskDescriptionElement);

        taskDetails.appendChild(taskMeta);


        // Action buttons

        const taskActions = document.createElement("div");

        taskActions.className = "task-actions";


        const editButton = document.createElement("button");

        editButton.type = "button";

        editButton.className = "task-action-button";

        editButton.textContent = "Edit";


        editButton.addEventListener("click", function() {

            editTask(task.id);

        });


        const deleteButton = document.createElement("button");

        deleteButton.type = "button";

        deleteButton.className = "task-action-button";

        deleteButton.textContent = "Delete";


        deleteButton.addEventListener("click", function() {

            deleteTask(task.id);

        });


        taskActions.appendChild(editButton);

        taskActions.appendChild(deleteButton);


        // Assemble task card

        taskItem.appendChild(checkbox);

        taskItem.appendChild(taskDetails);

        taskItem.appendChild(taskActions);


        taskList.appendChild(taskItem);

    });

}


// =================================
// 18. COMPLETE TASK
// =================================

function toggleTask(taskId) {

    const tasks = getTasks();


    const updatedTasks = tasks.map(function(task) {

        if (task.id === taskId) {

            task.completed = !task.completed;

        }

        return task;

    });


    saveTasks(updatedTasks);


    renderTasks();

    updateDashboard();

}


// =================================
// 19. EDIT TASK
// =================================

function editTask(taskId) {

    const tasks = getTasks();


    const task = tasks.find(function(task) {

        return task.id === taskId;

    });


    if (!task) {

        return;

    }


    editingTaskId = taskId;


    taskTitle.value = task.title;

    taskDescription.value = task.description;

    taskDate.value = task.date;

    taskPriority.value = task.priority;


    taskFormHeading.textContent = "Edit Task";


    taskFormContainer.classList.remove("hidden");


    taskTitle.focus();

}


// =================================
// 20. DELETE TASK
// =================================

function deleteTask(taskId) {

    const confirmDelete = confirm(
        "Are you sure you want to delete this task?"
    );


    if (!confirmDelete) {

        return;

    }


    const tasks = getTasks();


    const updatedTasks = tasks.filter(function(task) {

        return task.id !== taskId;

    });


    saveTasks(updatedTasks);


    renderTasks();

    updateDashboard();

}


// =================================
// 21. FILTER TASKS
// =================================

const filterButtons = document.querySelectorAll(".filter-button");


filterButtons.forEach(function(button) {

    button.addEventListener("click", function() {

        currentFilter = button.dataset.filter;


        // Update active filter

        filterButtons.forEach(function(item) {

            item.classList.remove("active");

        });


        button.classList.add("active");


        renderTasks();

    });

});


// =================================
// 22. INITIALIZE TASKS
// =================================

renderTasks();

/* =================================
   23. PAGE NAVIGATION
================================= */

const navigationLinks = document.querySelectorAll(".nav-link");

const dashboardPage = document.querySelector("#dashboard-page");

const tasksPage = document.querySelector("#tasks-page");


navigationLinks.forEach(function(link) {

    link.addEventListener("click", function(event) {

        event.preventDefault();


        const selectedPage = link.dataset.page;


        // Hide all pages

        document.querySelectorAll(".content-page").forEach(function(page) {

            page.classList.add("hidden");

        });


        // Show selected page

        const targetPage = document.querySelector(
            "#" + selectedPage + "-page"
        );


        if (targetPage) {

            targetPage.classList.remove("hidden");

        }


        // Update active navigation link

        navigationLinks.forEach(function(item) {

            item.classList.remove("active");

        });


        link.classList.add("active");


        // Update dashboard when opened

        if (selectedPage === "dashboard") {

            updateDashboard();

        }

    });

});
// Supabase session is initialized at the bottom after all page functions load.

// =================================
// MEAL TRACKER
// =================================

const mealForm = document.querySelector("#meal-form");
const mealNameInput = document.querySelector("#meal-name");
const mealTypeInput = document.querySelector("#meal-type");
const mealDateInput = document.querySelector("#meal-date");
const mealList = document.querySelector("#meal-list");

// Get saved meals
function getMeals() {
    return JSON.parse(localStorage.getItem("taskplanner-meals")) || [];
}

// Save meals
function saveMeals(meals) {
    localStorage.setItem("taskplanner-meals", JSON.stringify(meals));
}

// Display meals
function renderMeals() {
    const meals = getMeals();

    mealList.innerHTML = "";

    if (meals.length === 0) {
        mealList.textContent = "No meals added yet.";
        return;
    }

    meals.forEach(function (meal) {
        const mealCard = document.createElement("div");
        mealCard.classList.add("meal-card");

        const mealTitle = document.createElement("h4");
        mealTitle.textContent = meal.name;

        const mealDetails = document.createElement("p");
        mealDetails.textContent = `${meal.type} | ${meal.date}`;

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function () {
            deleteMeal(meal.id);
        });

        mealCard.appendChild(mealTitle);
        mealCard.appendChild(mealDetails);
        mealCard.appendChild(deleteButton);

        mealList.appendChild(mealCard);
    });
}

// Add a meal
mealForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const newMeal = {
        id: Date.now().toString(),
        name: mealNameInput.value.trim(),
        type: mealTypeInput.value,
        date: mealDateInput.value
    };

    const meals = getMeals();
    meals.push(newMeal);

    saveMeals(meals);
    renderMeals();

    mealForm.reset();
});

// Delete a meal
function deleteMeal(mealId) {
    const meals = getMeals();

    const updatedMeals = meals.filter(function (meal) {
        return meal.id !== mealId;
    });

    saveMeals(updatedMeals);
    renderMeals();
}

// Display saved meals when the page loads
renderMeals();
// =================================
// ACTIVITY TRACKER
// =================================

const activityForm = document.querySelector("#activity-form");
const activityNameInput = document.querySelector("#activity-name");
const activityDurationInput = document.querySelector("#activity-duration");
const activityDateInput = document.querySelector("#activity-date");
const activityList = document.querySelector("#activity-list");

// Get saved activities
function getActivities() {
    return JSON.parse(localStorage.getItem("taskplanner-activities")) || [];
}

// Save activities
function saveActivities(activities) {
    localStorage.setItem(
        "taskplanner-activities",
        JSON.stringify(activities)
    );
}

// Display activities
function renderActivities() {
    const activities = getActivities();

    activityList.innerHTML = "";

    if (activities.length === 0) {
        activityList.textContent = "No activities added yet.";
        return;
    }

    activities.forEach(function (activity) {
        const activityCard = document.createElement("div");
        activityCard.classList.add("activity-card");

        const activityTitle = document.createElement("h4");
        activityTitle.textContent = activity.name;

        const activityDetails = document.createElement("p");
        activityDetails.textContent =
            `${activity.duration} minutes | ${activity.date}`;

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function () {
            deleteActivity(activity.id);
        });

        activityCard.appendChild(activityTitle);
        activityCard.appendChild(activityDetails);
        activityCard.appendChild(deleteButton);

        activityList.appendChild(activityCard);
    });
}

// Add an activity
activityForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const newActivity = {
        id: Date.now().toString(),
        name: activityNameInput.value.trim(),
        duration: Number(activityDurationInput.value),
        date: activityDateInput.value
    };

    if (!newActivity.name || newActivity.duration <= 0) {
        alert("Please enter a valid activity and duration.");
        return;
    }

    const activities = getActivities();
    activities.push(newActivity);

    saveActivities(activities);
    renderActivities();

    activityForm.reset();
});

// Delete an activity
function deleteActivity(activityId) {
    const activities = getActivities();

    const updatedActivities = activities.filter(function (activity) {
        return activity.id !== activityId;
    });

    saveActivities(updatedActivities);
    renderActivities();
}

// Display saved activities when the page loads
renderActivities();

// =================================
// BUDGET MANAGEMENT
// =================================

const budgetForm = document.querySelector("#budget-form");
const budgetAmountInput = document.querySelector("#budget-amount");

const expenseForm = document.querySelector("#expense-form");
const expenseNameInput = document.querySelector("#expense-name");
const expenseAmountInput = document.querySelector("#expense-amount");
const expenseCategoryInput = document.querySelector("#expense-category");
const expenseDateInput = document.querySelector("#expense-date");

const totalBudgetDisplay = document.querySelector("#total-budget");
const totalExpensesDisplay = document.querySelector("#total-expenses");
const remainingBalanceDisplay = document.querySelector("#remaining-balance");
const expenseList = document.querySelector("#expense-list");

// Get saved budget information
function getBudgetData() {
    return JSON.parse(localStorage.getItem("taskplanner-budget")) || {
        total: 0,
        expenses: []
    };
}

// Save budget information
function saveBudgetData(data) {
    localStorage.setItem("taskplanner-budget", JSON.stringify(data));
}

// Display budget summary
function renderBudget() {
    const budgetData = getBudgetData();

    const totalExpenses = budgetData.expenses.reduce(
        function (sum, expense) {
            return sum + Number(expense.amount);
        },
        0
    );

    const remaining = budgetData.total - totalExpenses;

    totalBudgetDisplay.textContent = `₹${budgetData.total}`;
    totalExpensesDisplay.textContent = `₹${totalExpenses}`;
    remainingBalanceDisplay.textContent = `₹${remaining}`;

    // Update dashboard if its function exists
    if (typeof updateDashboard === "function") {
        updateDashboard();
    }

    renderExpenses();
}

// Save total budget
budgetForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const amount = Number(budgetAmountInput.value);

    if (amount <= 0) {
        alert("Please enter a valid budget.");
        return;
    }

    const budgetData = getBudgetData();
    budgetData.total = amount;

    saveBudgetData(budgetData);
    renderBudget();

    budgetForm.reset();

    alert("Budget saved successfully!");
});

// Add an expense
expenseForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const budgetData = getBudgetData();

    const newExpense = {
        id: Date.now().toString(),
        name: expenseNameInput.value.trim(),
        amount: Number(expenseAmountInput.value),
        category: expenseCategoryInput.value,
        date: expenseDateInput.value
    };

    if (!newExpense.name || newExpense.amount <= 0) {
        alert("Please enter valid expense details.");
        return;
    }

    budgetData.expenses.push(newExpense);

    saveBudgetData(budgetData);
    renderBudget();

    expenseForm.reset();
});

// Display expenses
function renderExpenses() {
    const budgetData = getBudgetData();

    expenseList.innerHTML = "";

    if (budgetData.expenses.length === 0) {
        expenseList.textContent = "No expenses added yet.";
        return;
    }

    budgetData.expenses.forEach(function (expense) {
        const expenseCard = document.createElement("div");
        expenseCard.classList.add("expense-card");

        const expenseTitle = document.createElement("h4");
        expenseTitle.textContent = expense.name;

        const expenseDetails = document.createElement("p");
        expenseDetails.textContent =
            `₹${expense.amount} | ${expense.category} | ${expense.date}`;

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function () {
            deleteExpense(expense.id);
        });

        expenseCard.appendChild(expenseTitle);
        expenseCard.appendChild(expenseDetails);
        expenseCard.appendChild(deleteButton);

        expenseList.appendChild(expenseCard);
    });
}

// Delete an expense
function deleteExpense(expenseId) {
    const budgetData = getBudgetData();

    budgetData.expenses = budgetData.expenses.filter(
        function (expense) {
            return expense.id !== expenseId;
        }
    );

    saveBudgetData(budgetData);
    renderBudget();
}

// Display saved budget information
renderBudget();
// =================================
// CALENDAR & SCHEDULE
// =================================

let calendarCurrentDate = new Date();
let calendarSelectedDate = new Date();

function renderCalendar() {
    const calendarGrid = document.getElementById("calendar-grid");
    const monthYear = document.getElementById("calendar-month-year");

    if (!calendarGrid || !monthYear) return;

    calendarGrid.innerHTML = "";

    const year = calendarCurrentDate.getFullYear();
    const month = calendarCurrentDate.getMonth();

    monthYear.textContent = calendarCurrentDate.toLocaleDateString(
        "en-US",
        { month: "long", year: "numeric" }
    );

    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    days.forEach(day => {
        const dayElement = document.createElement("div");
        dayElement.className = "calendar-day";
        dayElement.textContent = day;
        calendarGrid.appendChild(dayElement);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    const tasks = JSON.parse(
        localStorage.getItem("taskplanner-tasks")
    ) || [];

    for (let i = 0; i < firstDay; i++) {
        const emptyCell = document.createElement("div");
        emptyCell.className = "calendar-date empty";
        calendarGrid.appendChild(emptyCell);
    }

    for (let day = 1; day <= totalDays; day++) {
        const date = new Date(year, month, day);
        const dateString = [
            year,
            String(month + 1).padStart(2, "0"),
            String(day).padStart(2, "0")
        ].join("-");

        const dateElement = document.createElement("button");
        dateElement.type = "button";
        dateElement.className = "calendar-date";
        dateElement.textContent = day;

        const today = new Date();

        if (date.toDateString() === today.toDateString()) {
            dateElement.classList.add("today");
        }

        if (date.toDateString() === calendarSelectedDate.toDateString()) {
            dateElement.classList.add("selected");
        }

        if (tasks.some(task => task.date === dateString)) {
            dateElement.classList.add("has-task");
        }

        dateElement.addEventListener("click", () => {
            calendarSelectedDate = date;
            renderCalendar();
            showCalendarTasks(dateString);
        });

        calendarGrid.appendChild(dateElement);
    }

    const selectedDateString = [
        calendarSelectedDate.getFullYear(),
        String(calendarSelectedDate.getMonth() + 1).padStart(2, "0"),
        String(calendarSelectedDate.getDate()).padStart(2, "0")
    ].join("-");

    showCalendarTasks(selectedDateString);
}

function showCalendarTasks(dateString) {
    const heading = document.getElementById("selected-date-heading");
    const taskList = document.getElementById("calendar-task-list");

    if (!heading || !taskList) return;

    const tasks = JSON.parse(
        localStorage.getItem("taskplanner-tasks")
    ) || [];

    const selectedTasks = tasks.filter(task => task.date === dateString);

    heading.textContent = new Date(
        dateString + "T00:00:00"
    ).toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    taskList.innerHTML = "";

    if (selectedTasks.length === 0) {
        taskList.textContent = "No tasks scheduled for this date.";
        return;
    }

    selectedTasks.forEach(task => {
        const taskElement = document.createElement("div");
        taskElement.className = "calendar-task-item";

        const title = document.createElement("strong");
        title.textContent = task.title;

        const status = document.createElement("p");
        status.textContent = task.completed ? "Completed" : "Pending";

        taskElement.appendChild(title);
        taskElement.appendChild(status);

        taskList.appendChild(taskElement);
    });
}

document.getElementById("prev-month")?.addEventListener("click", () => {
    calendarCurrentDate.setMonth(calendarCurrentDate.getMonth() - 1);
    renderCalendar();
});

document.getElementById("next-month")?.addEventListener("click", () => {
    calendarCurrentDate.setMonth(calendarCurrentDate.getMonth() + 1);
    renderCalendar();
});

renderCalendar();
// =================================
// REMINDERS & NOTIFICATIONS
// =================================

function renderReminders() {
    const upcomingContainer = document.getElementById("upcoming-reminders");
    const overdueContainer = document.getElementById("overdue-reminders");

    if (!upcomingContainer || !overdueContainer) return;

    const tasks = JSON.parse(
        localStorage.getItem("taskplanner-tasks")
    ) || [];

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcomingTasks = [];
    const overdueTasks = [];

    tasks.forEach(task => {
        if (!task.date || task.completed) return;

        const taskDate = new Date(task.date + "T00:00:00");

        if (taskDate < today) {
            overdueTasks.push(task);
        } else {
            upcomingTasks.push(task);
        }
    });

    upcomingContainer.innerHTML = "";
    overdueContainer.innerHTML = "";

    function createReminderCard(task, isOverdue) {
        const card = document.createElement("div");
        card.className = isOverdue
            ? "reminder-card overdue"
            : "reminder-card";

        const title = document.createElement("h3");
        title.textContent = task.title;

        const date = document.createElement("p");
        date.textContent = "Due: " + task.date;

        const status = document.createElement("p");
        status.textContent = isOverdue ? "Overdue" : "Upcoming";

        card.appendChild(title);
        card.appendChild(date);
        card.appendChild(status);

        return card;
    }

    if (upcomingTasks.length === 0) {
        upcomingContainer.textContent = "No upcoming tasks.";
    } else {
        upcomingTasks.forEach(task => {
            upcomingContainer.appendChild(
                createReminderCard(task, false)
            );
        });
    }

    if (overdueTasks.length === 0) {
        overdueContainer.textContent = "No overdue tasks.";
    } else {
        overdueTasks.forEach(task => {
            overdueContainer.appendChild(
                createReminderCard(task, true)
            );
        });
    }
}

renderReminders();
// =================================
// BROWSER NOTIFICATIONS
// =================================

const notificationButton = document.getElementById("enable-notifications");

if (notificationButton) {
    notificationButton.addEventListener("click", async () => {

        if (!("Notification" in window)) {
            alert("Your browser does not support notifications.");
            return;
        }

        const permission = await Notification.requestPermission();

        if (permission === "granted") {
            new Notification("Task Planner", {
                body: "Notifications have been enabled successfully!"
            });

            notificationButton.textContent = "Notifications Enabled";
            notificationButton.disabled = true;

        } else {
            alert("Notification permission was not granted.");
        }
    });
}
// =================================
// WELLBEING TRACKERS
// =================================

function readRecords(key) {
    return JSON.parse(localStorage.getItem(key)) || [];
}

function writeRecords(key, records) {
    localStorage.setItem(key, JSON.stringify(records));
}

// ---------- EXERCISE ----------

const exerciseForm = document.querySelector("#exercise-form");
const exerciseList = document.querySelector("#exercise-list");

function renderExercises() {
    if (!exerciseList) return;

    const records = readRecords("taskplanner-exercises");
    exerciseList.innerHTML = "";

    if (!records.length) {
        exerciseList.textContent = "No exercise records added yet.";
        return;
    }

    records.forEach(record => {
        const card = document.createElement("div");
        card.className = "exercise-card";
        card.textContent =
            `${record.name} — ${record.duration} minutes — ${record.date}`;

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.textContent = "Delete";

        deleteBtn.onclick = () => {
            writeRecords(
                "taskplanner-exercises",
                records.filter(item => item.id !== record.id)
            );
            renderExercises();
        };

        card.appendChild(deleteBtn);
        exerciseList.appendChild(card);
    });
}

exerciseForm?.addEventListener("submit", function(event) {
    event.preventDefault();

    const name = document.querySelector("#exercise-name").value.trim();
    const duration = Number(document.querySelector("#exercise-duration").value);
    const date = document.querySelector("#exercise-date").value;

    if (!name || duration <= 0 || !date) return;

    const records = readRecords("taskplanner-exercises");

    records.push({
        id: Date.now().toString(),
        name,
        duration,
        date
    });

    writeRecords("taskplanner-exercises", records);
    exerciseForm.reset();
    renderExercises();
});

renderExercises();

// ---------- SLEEP ----------

const sleepForm = document.querySelector("#sleep-form");
const sleepList = document.querySelector("#sleep-list");

function renderSleep() {
    if (!sleepList) return;

    const records = readRecords("taskplanner-sleep");
    sleepList.innerHTML = "";

    if (!records.length) {
        sleepList.textContent = "No sleep records added yet.";
        return;
    }

    records.forEach(record => {
        const card = document.createElement("div");
        card.className = "sleep-card";

        card.textContent =
            `${record.hours} hours | ${record.date}` +
            (record.notes ? ` | ${record.notes}` : "");

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.textContent = "Delete";

        deleteBtn.onclick = () => {
            writeRecords(
                "taskplanner-sleep",
                records.filter(item => item.id !== record.id)
            );
            renderSleep();
        };

        card.appendChild(deleteBtn);
        sleepList.appendChild(card);
    });
}

sleepForm?.addEventListener("submit", function(event) {
    event.preventDefault();

    const date = document.querySelector("#sleep-date").value;
    const hours = Number(document.querySelector("#sleep-hours").value);
    const notes = document.querySelector("#sleep-notes").value.trim();

    if (!date || hours <= 0 || hours > 24) return;

    const records = readRecords("taskplanner-sleep");

    records.push({
        id: Date.now().toString(),
        date,
        hours,
        notes
    });

    writeRecords("taskplanner-sleep", records);
    sleepForm.reset();
    renderSleep();
});

renderSleep();

// ---------- WATER INTAKE ----------

const waterAmount = document.querySelector("#water-amount");
const waterGoal = document.querySelector("#water-goal");
const waterTotal = document.querySelector("#water-total");
const waterProgress = document.querySelector("#water-progress");
const addWaterButton = document.querySelector("#add-water-button");

function todayString() {
    const now = new Date();
    return [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");
}

function renderWater() {
    const records = readRecords("taskplanner-water");
    const today = todayString();

    const total = records
        .filter(record => record.date === today)
        .reduce((sum, record) => sum + record.amount, 0);

    const goal = Number(localStorage.getItem("taskplanner-water-goal")) || 2000;

    if (waterGoal) waterGoal.value = goal;
    if (waterTotal) waterTotal.textContent = `${total} ml consumed today`;

    if (waterProgress) {
        waterProgress.textContent =
            `Daily goal: ${goal} ml (${Math.min(100, Math.round(total / goal * 100))}%)`;
    }
}

waterGoal?.addEventListener("change", function() {
    const goal = Number(waterGoal.value);
    if (goal > 0) {
        localStorage.setItem("taskplanner-water-goal", goal);
        renderWater();
    }
});

addWaterButton?.addEventListener("click", function() {
    const amount = Number(waterAmount.value);

    if (!amount || amount <= 0) {
        alert("Enter a valid water amount.");
        return;
    }

    const records = readRecords("taskplanner-water");

    records.push({
        id: Date.now().toString(),
        amount,
        date: todayString()
    });

    writeRecords("taskplanner-water", records);
    waterAmount.value = "";
    renderWater();
});

renderWater();

// Water reminder button
document.querySelector("#water-reminder-button")?.addEventListener("click", async function() {
    if (!("Notification" in window)) {
        alert("Notifications are not supported by this browser.");
        return;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
        new Notification("Water Reminder", {
            body: "Remember to drink some water."
        });
        alert("Water reminder notification enabled for testing.");
    } else {
        alert("Notification permission was not granted.");
    }
});
// =================================
// SETTINGS
// =================================

const saveSettingsButton = document.querySelector("#save-settings-button");
const settingsName = document.querySelector("#settings-name");
const settingsEmail = document.querySelector("#settings-email");

function loadSettings() {
    const settings = JSON.parse(
        localStorage.getItem("taskplanner-settings") || "{}"
    );

    if (settings.name && settingsName) {
        settingsName.value = settings.name;
    }

    if (settings.email && settingsEmail) {
        settingsEmail.value = settings.email;
    }
}

saveSettingsButton?.addEventListener("click", function() {
    const name = settingsName.value.trim();

    if (!name) {
        alert("Please enter your display name.");
        return;
    }

    const settings = {
        name,
        email: settingsEmail.value
    };

    localStorage.setItem("taskplanner-settings", JSON.stringify(settings));

    const profileName = document.querySelector("#profile-name");
    const greeting = document.querySelector("#dashboard-greeting");
    const welcomeHeading = document.querySelector("#welcome-heading");

    if (profileName) profileName.textContent = name;
    if (greeting) greeting.textContent = `Welcome back, ${name}`;
    if (welcomeHeading) welcomeHeading.textContent = `Welcome to your Task Planner, ${name}`;

    alert("Settings saved successfully.");
});

loadSettings();

// =================================
// HISTORY
// =================================

const historyContent = document.querySelector("#history-content");

function getHistory() {
    return JSON.parse(localStorage.getItem("taskplanner-history") || "[]");
}

function logHistory(action, details = "") {
    const history = getHistory();

    history.unshift({
        action,
        details,
        date: new Date().toLocaleString()
    });

    localStorage.setItem(
        "taskplanner-history",
        JSON.stringify(history.slice(0, 100))
    );

    renderHistory();
}

function renderHistory() {
    if (!historyContent) return;

    const history = getHistory();
    historyContent.innerHTML = "";

    if (history.length === 0) {
        historyContent.textContent = "No history recorded yet.";
        return;
    }

    history.forEach(item => {
        const card = document.createElement("div");
        card.className = "history-card";

        const title = document.createElement("h4");
        title.textContent = item.action;

        const details = document.createElement("p");
        details.textContent = item.details;

        const date = document.createElement("small");
        date.textContent = item.date;

        card.append(title, details, date);
        historyContent.appendChild(card);
    });
}

renderHistory();

// Log important form actions
document.addEventListener("submit", function(event) {
    const form = event.target;

    if (form.id === "task-form") {
        logHistory("Task saved", document.querySelector("#task-title").value);
    }

    if (form.id === "meal-form") {
        logHistory("Meal added", document.querySelector("#meal-name").value);
    }

    if (form.id === "activity-form") {
        logHistory("Activity added", document.querySelector("#activity-name").value);
    }

    if (form.id === "expense-form") {
        logHistory("Expense added", document.querySelector("#expense-name").value);
    }

    if (form.id === "budget-form") {
        logHistory("Budget updated", document.querySelector("#budget-amount").value);
    }

    if (form.id === "exercise-form") {
        logHistory("Exercise recorded", document.querySelector("#exercise-name").value);
    }

    if (form.id === "sleep-form") {
        logHistory("Sleep recorded", document.querySelector("#sleep-hours").value + " hours");
    }
}, true);

// Water history
addWaterButton?.addEventListener("click", function() {
    const amount = Number(waterAmount.value);
    if (amount > 0) logHistory("Water intake recorded", `${amount} ml`);
});

// Settings history
saveSettingsButton?.addEventListener("click", function() {
    logHistory("Settings updated", settingsName.value);
});

// Refresh pages when opened
document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", function() {
        const page = link.dataset.page;

        if (page === "exercise") renderExercises();
        if (page === "sleep") renderSleep();
        if (page === "water") renderWater();
        if (page === "history") renderHistory();
        if (page === "calendar") renderCalendar();
        if (page === "reminders") renderReminders();
    });
});

console.log("Task Planner updated successfully.");
// ===============================
// DARK MODE
// ===============================

const themeToggle = document.getElementById("theme-toggle");
const themeLabel = document.getElementById("theme-label");
const themeCircle = document.querySelector(".theme-toggle-circle");

const savedTheme = localStorage.getItem("taskplanner-theme");

// Apply saved theme on page load
if (savedTheme === "dark") {
    document.body.classList.add("dark-mode");

    if (themeLabel) {
        themeLabel.textContent = "Dark Mode";
    }

    if (themeCircle) {
        themeCircle.textContent = "☀";
    }
} else {
    if (themeLabel) {
        themeLabel.textContent = "Light Mode";
    }

    if (themeCircle) {
        themeCircle.textContent = "☾";
    }
}

// Toggle theme
if (themeToggle) {
    themeToggle.addEventListener("click", function () {

        document.body.classList.toggle("dark-mode");

        const isDark = document.body.classList.contains("dark-mode");

        if (themeLabel) {
            themeLabel.textContent = isDark
                ? "Dark Mode"
                : "Light Mode";
        }

        if (themeCircle) {
            themeCircle.textContent = isDark
                ? "☀"
                : "☾";
        }

        localStorage.setItem(
            "taskplanner-theme",
            isDark ? "dark" : "light"
        );

    });
}


// Initialize Supabase login/session after all app code is loaded.
initializeSupabaseAuth();

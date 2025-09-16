const DOM = {
    select: (selector) => document.querySelector(selector),
    selectAll: (selector) => document.querySelectorAll(selector),
    create: (tag, className = '', content = '') => {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (content) element.textContent = content;
        return element;
    },
    empty: (element) => {
        while (element.firstChild) {
            element.removeChild(element.firstChild);
        }
    }
};

const Storage = {
    key: 'kanbanTasks',

    save: (data) => {
        try {
            localStorage.setItem(Storage.key, JSON.stringify(data));
            return true;
        } catch (error) {
            console.error('Failed to save to localStorage:', error);
            return false;
        }
    },

    load: () => {
        try {
            const data = localStorage.getItem(Storage.key);
            return data ? JSON.parse(data) : [];
        } catch (error) {
            console.error('Failed to load from localStorage:', error);
            return [];
        }
    },

    clear: () => {
        try {
            localStorage.removeItem(Storage.key);
            return true;
        } catch (error) {
            console.error('Failed to clear localStorage:', error);
            return false;
        }
    }
};

const generateId = () => {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
};

class TaskManager {
    constructor() {
        this.tasks = Storage.load();
    }

    createTask(title, description) {
        const task = {
            id: generateId(),
            title: title.trim(),
            description: description.trim(),
            status: 'todo',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        this.tasks.push(task);
        this.saveTasks();
        return task;
    }

    updateTaskStatus(taskId, newStatus) {
        const task = this.tasks.find(t => t.id === taskId);
        if (task) {
            task.status = newStatus;
            task.updatedAt = new Date().toISOString();
            this.saveTasks();
            return true;
        }
        return false;
    }

    deleteTask(taskId) {
        const index = this.tasks.findIndex(t => t.id === taskId);
        if (index !== -1) {
            this.tasks.splice(index, 1);
            this.saveTasks();
            return true;
        }
        return false;
    }

    getTasksByStatus(status) {
        return this.tasks.filter(task => task.status === status);
    }

    saveTasks() {
        Storage.save(this.tasks);
    }

    getAllTasks() {
        return this.tasks;
    }
}

class DragDropHandler {
    constructor(onTaskMove) {
        this.onTaskMove = onTaskMove;
        this.draggedTask = null;
        this.setupEventListeners();
    }

    setupEventListeners() {
        document.addEventListener('dragstart', (e) => {
            if (e.target.classList.contains('task-card')) {
                this.draggedTask = e.target;
                e.target.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
            }
        });

        document.addEventListener('dragend', (e) => {
            if (e.target.classList.contains('task-card')) {
                e.target.classList.remove('dragging');
                this.draggedTask = null;
            }
        });

        document.addEventListener('dragover', (e) => {
            e.preventDefault();
            const column = e.target.closest('.column');
            if (column) {
                e.dataTransfer.dropEffect = 'move';
            }
        });

        document.addEventListener('dragenter', (e) => {
            const column = e.target.closest('.column');
            if (column) {
                column.classList.add('drag-over');
            }
        });

        document.addEventListener('dragleave', (e) => {
            const column = e.target.closest('.column');
            if (column && !column.contains(e.relatedTarget)) {
                column.classList.remove('drag-over');
            }
        });

        document.addEventListener('drop', (e) => {
            e.preventDefault();
            const column = e.target.closest('.column');

            if (column && this.draggedTask) {
                column.classList.remove('drag-over');
                const newStatus = column.dataset.status;
                const taskId = this.draggedTask.dataset.taskId;

                if (this.onTaskMove) {
                    this.onTaskMove(taskId, newStatus);
                }
            }
        });
    }

    makeDraggable(element) {
        element.draggable = true;
    }
}

class UIRenderer {
    constructor(taskManager) {
        this.taskManager = taskManager;
    }

    createTaskCard(task, isNew = false) {
        const taskCard = DOM.create('div', `task-card ${isNew ? 'new-task' : ''}`, '');
        taskCard.dataset.taskId = task.id;

        taskCard.innerHTML = `
            <div class="task-title">${this.escapeHtml(task.title)}</div>
            <div class="task-description">${this.escapeHtml(task.description)}</div>
            <div class="task-meta">
                <button class="delete-btn" data-task-id="${task.id}">Delete</button>
            </div>
        `;

        return taskCard;
    }

    renderTasks() {
        const statuses = ['todo', 'in-progress', 'done'];

        statuses.forEach(status => {
            const tasks = this.taskManager.getTasksByStatus(status);
            const listElement = DOM.select(`#${this.getListId(status)}`);
            const countElement = DOM.select(`#${this.getCountId(status)}`);

            DOM.empty(listElement);

            if (tasks.length === 0) {
                const emptyState = DOM.create('div', 'empty-state', 'No tasks yet');
                listElement.appendChild(emptyState);
            } else {
                tasks.forEach(task => {
                    const taskCard = this.createTaskCard(task);
                    listElement.appendChild(taskCard);
                });
            }

            countElement.textContent = tasks.length;
        });
    }

    addTaskToUI(task) {
        const listElement = DOM.select(`#${this.getListId(task.status)}`);
        const emptyState = listElement.querySelector('.empty-state');

        if (emptyState) {
            listElement.removeChild(emptyState);
        }

        const taskCard = this.createTaskCard(task, true);
        listElement.appendChild(taskCard);

        const countElement = DOM.select(`#${this.getCountId(task.status)}`);
        const currentCount = parseInt(countElement.textContent) || 0;
        countElement.textContent = currentCount + 1;
    }

    getListId(status) {
        const mapping = {
            'todo': 'todoList',
            'in-progress': 'inProgressList',
            'done': 'doneList'
        };
        return mapping[status];
    }

    getCountId(status) {
        const mapping = {
            'todo': 'todoCount',
            'in-progress': 'inProgressCount',
            'done': 'doneCount'
        };
        return mapping[status];
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

class KanbanApp {
    constructor() {
        this.taskManager = new TaskManager();
        this.uiRenderer = new UIRenderer(this.taskManager);
        this.dragDropHandler = new DragDropHandler((taskId, newStatus) => {
            this.handleTaskMove(taskId, newStatus);
        });

        this.init();
    }

    init() {
        this.setupEventListeners();
        this.uiRenderer.renderTasks();
        this.makeTasksDraggable();
    }

    setupEventListeners() {
        DOM.select('#addTaskBtn').addEventListener('click', () => {
            DOM.select('#taskModal').classList.add('active');
        });

        const closeModal = () => {
            DOM.select('#taskModal').classList.remove('active');
        };

        DOM.select('#closeModal').addEventListener('click', closeModal);
        DOM.select('#cancelBtn').addEventListener('click', closeModal);

        const form = DOM.select('#addTaskForm');
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleFormSubmit();
            closeModal(); 
        });

        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('delete-btn')) {
                const taskId = e.target.dataset.taskId;
                this.handleTaskDelete(taskId);
            }
        });

        document.addEventListener('DOMNodeInserted', (e) => {
            if (e.target.classList && e.target.classList.contains('task-card')) {
                this.dragDropHandler.makeDraggable(e.target);
            }
        });
    }

    handleFormSubmit() {
        const titleInput = DOM.select('#taskTitle');
        const descriptionInput = DOM.select('#taskDescription');

        const title = titleInput.value.trim();
        const description = descriptionInput.value.trim();

        if (!title) {
            alert('Please enter a task title!');
            return;
        }

        const newTask = this.taskManager.createTask(title, description);

        this.uiRenderer.addTaskToUI(newTask);

        const taskCard = DOM.select(`[data-task-id="${newTask.id}"]`);
        this.dragDropHandler.makeDraggable(taskCard);

        titleInput.value = '';
        descriptionInput.value = '';
    }

    handleTaskDelete(taskId) {
        if (confirm('Are you sure you want to delete this task?')) {
            this.taskManager.deleteTask(taskId);
            this.uiRenderer.renderTasks();
            this.makeTasksDraggable();
        }
    }

    handleTaskMove(taskId, newStatus) {
        if (this.taskManager.updateTaskStatus(taskId, newStatus)) {
            this.uiRenderer.renderTasks();
            this.makeTasksDraggable();
        }
    }

    makeTasksDraggable() {
        const taskCards = DOM.selectAll('.task-card');
        taskCards.forEach(card => {
            this.dragDropHandler.makeDraggable(card);
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new KanbanApp();
});

document.addEventListener('DOMContentLoaded', () => {
    const existingTasks = Storage.load();
    if (existingTasks.length === 0) {
        const sampleTasks = [
            {
                id: generateId(),
                title: "Design Landing Page",
                description: "Create a modern landing page with responsive design and smooth animations",
                status: "todo",
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            },
            {
                id: generateId(),
                title: "API Integration",
                description: "Integrate REST API endpoints for user authentication and data management",
                status: "in-progress",
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            },
            {
                id: generateId(),
                title: "User Testing",
                description: "Conduct user testing sessions and gather feedback for improvements",
                status: "done",
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            }
        ];

        Storage.save(sampleTasks);
    }
});
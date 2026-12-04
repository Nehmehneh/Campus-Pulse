-- Campus Pulse - sample data (16 campus resources)
-- Safe to run more than once: INSERT IGNORE skips rows that already exist
-- (the pair name + building is UNIQUE).
-- No user accounts are created here. Register through the website, and create
-- an administrator with:  npm run create-admin

USE `campus_pulse`;

INSERT IGNORE INTO resources
  (name, category, building, location, description, opening_hours, capacity)
VALUES
-- Study areas ---------------------------------------------------------------
('Quiet Study Floor', 'study_area', 'Main Library', 'Floor 3',
 'Silent individual study floor with desk lamps and power outlets at every seat. Phone calls and group work are not allowed.',
 'Mon-Fri 08:00-23:00, Sat-Sun 10:00-20:00', 180),
('Group Study Rooms', 'study_area', 'Main Library', 'Floor 2, Rooms 201-212',
 'Twelve bookable rooms for groups of 4 to 8 students, each with a whiteboard and a wall display.',
 'Mon-Fri 08:00-22:00, Sat 10:00-18:00', 72),
('Student Union Lounge', 'study_area', 'Student Union', 'Ground floor',
 'Relaxed shared space with sofas and long tables. Background noise is normal; good for casual group work.',
 'Daily 07:30-22:00', 90),
('Engineering Commons', 'study_area', 'Engineering Building', 'Floor 1, Atrium',
 'Open collaborative area with movable tables, whiteboard walls and charging stations.',
 'Mon-Fri 07:00-21:00', 60),
('24-Hour Study Pod Area', 'study_area', 'Science Library', 'Basement level',
 'Small study pods that stay open around the clock during exam periods. Student ID card access after 22:00.',
 'Open 24 hours (exam periods)', 40),

-- Computer labs ---------------------------------------------------------------
('Engineering Computer Lab', 'computer_lab', 'Engineering Building', 'Room E-210',
 'Sixty Windows workstations with programming tools, CAD software and dual monitors. Classes may reserve the lab.',
 'Mon-Fri 08:00-20:00', 60),
('Library Computer Lab', 'computer_lab', 'Main Library', 'Floor 1',
 'General-purpose lab with 40 computers, scanners and headphones available at the desk.',
 'Mon-Fri 08:00-22:00, Sat-Sun 10:00-18:00', 40),
('Science Data Lab', 'computer_lab', 'Science Building', 'Room S-105',
 'High-performance workstations with statistics and data-analysis software (R, Python, MATLAB).',
 'Mon-Fri 09:00-18:00', 24),
('Business School Computer Lab', 'computer_lab', 'Business Building', 'Room B-034',
 'Thirty-five computers with spreadsheet, finance and presentation software.',
 'Mon-Fri 08:30-19:00', 35),

-- Printers --------------------------------------------------------------------
('Library Print Station', 'printer', 'Main Library', 'Floor 1, next to the help desk',
 'Black-and-white and colour printing, copying and scanning. Pay with your student card balance.',
 'Mon-Fri 08:00-22:00, Sat-Sun 10:00-18:00', NULL),
('Engineering Printer', 'printer', 'Engineering Building', 'Floor 2, hallway',
 'Black-and-white laser printer and A3 plotter for posters. Bring your own paper for the plotter.',
 'Mon-Fri 08:00-20:00', NULL),
('Student Union Print Kiosk', 'printer', 'Student Union', 'Ground floor, near the entrance',
 'Self-service kiosk for printing from USB sticks or the campus cloud. Colour and black-and-white.',
 'Daily 08:00-21:00', NULL),

-- Cafeterias ------------------------------------------------------------------
('Central Cafeteria', 'cafeteria', 'Student Union', 'Floor 1',
 'Main campus dining hall with hot meals, a salad bar and vegetarian and halal options. Busiest between 12:00 and 13:30.',
 'Mon-Fri 07:30-19:30, Sat 09:00-15:00', 300),
('Science Cafe', 'cafeteria', 'Science Building', 'Ground floor',
 'Coffee, sandwiches, pastries and light lunches. Usually shorter queues than the central cafeteria.',
 'Mon-Fri 07:30-17:00', 80),
('Library Coffee Corner', 'cafeteria', 'Main Library', 'Ground floor',
 'Quiet coffee bar with snacks and pastries. Drinks with lids may be taken to the study floors.',
 'Mon-Fri 08:00-21:00, Sat-Sun 10:00-17:00', 30),
('Engineering Canteen', 'cafeteria', 'Engineering Building', 'Floor 1, east wing',
 'Fast and affordable lunch menu with daily specials, pizza slices and a grab-and-go counter.',
 'Mon-Fri 10:30-15:00', 120);

import { useGetSolidMenuBasedOnRoleQuery } from "../../redux/api/solidMenuApi";
import { setIsAuthenticated, setUser } from "../../redux/features/userSlice";
import { env } from "../../adapters/env";
import { useSession } from "../../hooks/useSession";
import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import NavbarTwoMenu from "./navbar-two-menu";
import { SolidMenuItemIcon } from "./SolidMenuItemIcon";
import UserProfileMenu from "./user-profile-menu";
import { SolidButton } from "../shad-cn-ui";
import { SolidIcon } from "../shad-cn-ui/SolidIcon";

const NavbarOne = () => {
    const dispatch = useDispatch();
    const [visibleNavbar, setVisibleNavbar] = useState(false);

    const { data: menu } = useGetSolidMenuBasedOnRoleQuery("");

    const [currentMenu, setCurrentMenu] = useState();
    const [currentMainMenu, setCurrentMainMenu] = useState();
    const [searchTerm, setSearchTerm] = useState("");

    useEffect(() => {
        const sections = menu?.data ?? [];
        const defaultMenuKey = env("NEXT_PUBLIC_DEFAULT_MENU_KEY");
        const defaultSection = sections.find((section: any) => section.key === defaultMenuKey)
            ?? sections.find((section: any) => defaultMenuKey && section.moduleKey === defaultMenuKey)
            ?? sections[0];
        setCurrentMenu(defaultSection?.children);
        setCurrentMainMenu(defaultSection?.title);
    }, [menu])

    const { data } = useSession();

    // const handleToggle = () => setShow(!show);
    const handleToggle = () => setVisibleNavbar(!visibleNavbar);
    const handleMenu = (m: any) => {
        // setShow(true);
        setVisibleNavbar(!visibleNavbar);
        setCurrentMainMenu(m.title);
        setCurrentMenu(m.children);
    };

    useEffect(() => {
        if (data) {
            dispatch(setUser(data?.user));
            dispatch(setIsAuthenticated(true));
        }
    }, [data]);

    const [isSearchShow, setSearchShow] = useState(false);
    const searchRef = useRef<HTMLDivElement>(null);

    const handleClickOutside = (event: any) => {
        if (searchRef.current && !searchRef.current.contains(event.target)) {
            setSearchShow(false);
        }
    };

    useEffect(() => {
        if (isSearchShow) {
            document.addEventListener("mousedown", handleClickOutside);
        } else {
            document.removeEventListener("mousedown", handleClickOutside);
        }

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isSearchShow]);



    return (
        <div className="flex flex-col md:flex-row justify-between navBar">

            {/* commented this as this is not working properly @Jenendar to figure this out... */}
            {currentMainMenu && (
                <div>
                    <a
                        className={
                            visibleNavbar
                                ? "navtwo-toggle active-menu-image"
                                : "navtwo-toggle"
                        }
                        onClick={handleToggle}
                    >
                        <img
                            style={{ cursor: "pointer" }}
                            src={`/images/menu-toggle.png`}
                            alt="Solid"
                        />
                    </a>
                </div>
            )}
            <div className="navBarOne">
                <div>
                    <div className="navbar-menu">
                        <>
                            {menu && menu.data.length > 0 && menu.data.map((m: any) => (
                                <div
                                    key={m.title}
                                    className={`menu-item ${currentMainMenu === m.title ? "active-menu-image" : ""}`}
                                >
                                    <a onClick={() => handleMenu(m)}>
                                        {m.iconName ? (
                                            <SolidMenuItemIcon item={{ icon: m.iconName }} size={30} />
                                        ) : m.icon ? (
                                            <img
                                                style={{ cursor: "pointer", width: "30px" }}
                                                src={m.icon.startsWith("/") ? m.icon : `${env("API_URL")}/${m.icon}`}
                                                alt="Solid"
                                            />
                                        ) : null}
                                    </a>
                                </div>
                            ))}
                        </>
                    </div>
                </div>
                <UserProfileMenu></UserProfileMenu>
            </div>
            {currentMenu && (
                <div className={visibleNavbar ? "show navBarTwo" : "hide navBarTwo"}>
                    <div className="flex relative justify-between items-center pt-6 px-4 pb-4 mb-4">
                        <div className="absolute bottom-0" style={{ width: 50, height: 0.8, background: '#d8e2ea' }}></div>
                        {!isSearchShow && <div className="text-base font-semibold">{currentMainMenu && currentMainMenu}</div>}
                        {isSearchShow === false && (
                            <SolidButton
                                variant="ghost"
                                aria-label="Search"
                                className="transparent-background min-w-0 rounded-sm border border-[var(--surface-200)] px-2 py-1"
                                onClick={() => setSearchShow(true)}
                                leftIcon={<SolidIcon name="si-search" />}
                            />
                        )}
                        {isSearchShow && (
                            <div className="w-full" style={{ position: 'relative' }} ref={searchRef}>
                                <div className="input-icon inputDiv navtwo-searchbox">
                                    <SolidIcon name="si-search" className="text-sm" />
                                    <input
                                        type="text"
                                        placeholder="Search"
                                        className="small-input text-sm w-full pr-12"
                                        value={searchTerm}
                                        onChange={(event) => setSearchTerm(event.target.value)}
                                    />
                                </div>
                                <div className="absolute max-h-1rem" style={{ top: 5, right: 5 }}>
                                    <img
                                        style={{ cursor: "pointer", maxHeight: '1.3rem' }}
                                        src="/images/icons/jump-to-icon.png"
                                        alt="Solid"
                                    />
                                </div>
                            </div>
                        )}
                        {/* <div className="input-icon inputDiv navtwo-searchbox">
                            <Search size={14} style={{ color: '#8D9199' }} aria-hidden />
                            <input
                                type="text"
                                placeholder="Jump to."
                                name="lastName"
                                id="lastName"
                                onChange={(e) => setSearchTerm(e.target.value)}
                                value={searchTerm}
                                className=""
                            />
                            <img
                                style={{ cursor: "pointer" }}
                                src="/images/icons/jump-to-icon.png"
                                alt="Solid"
                            />
                        </div> */}
                    </div>
                    {/* <div className="flex flex-col md:flex-row navtwo-header justify-between">
            <div className="text-sm font-semibold">{currentMainMenu && currentMainMenu}</div> */}
                    {/* <a
              className={
                visibleNavbar
                  ? "navtwo-toggle active-menu-image"
                  : "navtwo-toggle"
              }
              onClick={handleToggle}
            >
              <img
                style={{ cursor: "pointer" }}
                src={`/images/menu-toggle.png`}
                alt="Solid"
              />
            </a> */}
                    {/* </div> */}
                    {/* <div className="input-icon inputDiv navtwo-searchbox">
              <Search size={14} style={{ color: '#8D9199' }} aria-hidden />
              <input
                type="text"
                placeholder="Jump to."
                name="lastName"
                id="lastName"
                onChange={(e) => setSearchTerm(e.target.value)}
                value={searchTerm}
                className=""
              />
              <img
                style={{ cursor: "pointer" }}
                src="/images/icons/jump-to-icon.png"
                alt="Solid"
              />
            </div> */}

                    {/* <Button leftIcon={<Search size={14} />} className="solid-btn--outline" onClick={handleSearch} /> */}
                    {/* </div> */}

                    <div
                        className={
                            visibleNavbar ? "navTwoMenuLayout px-2 show" : "navTwoMenuLayout hide"
                        }
                    >
                        <NavbarTwoMenu menuItems={currentMenu}></NavbarTwoMenu>
                    </div>
                </div>
            )}
        </div>
    );
};

export default NavbarOne;
